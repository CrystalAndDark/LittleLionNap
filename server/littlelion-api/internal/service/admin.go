package service

import (
	"context"
	"net/url"
	"strconv"
	"strings"

	"cloudrun-gin/internal/auth"
	"cloudrun-gin/internal/models"
	"cloudrun-gin/internal/pgrest"
)

const applicationColumns = "id,user_id,child_name,child_grade,reason,status,review_note,reviewed_by,reviewed_at,created_at"

// EnsureAdmin 在没有任何管理员时创建内置管理员账号，返回是否新建。
func (s *Service) EnsureAdmin(ctx context.Context, username, password string) (bool, error) {
	q := url.Values{}
	q.Set("select", "id")
	q.Set("role", "eq.admin")
	q.Set("limit", "1")

	var admins []models.Account
	if err := s.DB.Select(ctx, "app_user", q, &admins); err != nil {
		return false, err
	}
	if len(admins) > 0 {
		return false, nil
	}

	hash, err := auth.HashPassword(password)
	if err != nil {
		return false, err
	}

	body := map[string]any{
		"username":      username,
		"password_hash": hash,
		"display_name":  "系统管理员",
		"role":          "admin",
		"status":        "active",
	}
	var created models.Account
	if err := s.DB.InsertOne(ctx, "app_user", body, &created); err != nil {
		if pgrest.IsConflict(err) {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

// ListApplications 返回申请列表，补齐申请人信息。
func (s *Service) ListApplications(ctx context.Context, status string) ([]models.ApplicationView, error) {
	q := url.Values{}
	q.Set("select", applicationColumns)
	q.Set("order", "created_at.desc")
	if status != "" {
		q.Set("status", "eq."+status)
	}

	var apps []models.Application
	if err := s.DB.Select(ctx, "account_application", q, &apps); err != nil {
		return nil, err
	}
	views := make([]models.ApplicationView, 0, len(apps))
	if len(apps) == 0 {
		return views, nil
	}

	ids := make([]string, 0, len(apps))
	for _, app := range apps {
		ids = append(ids, strconv.FormatInt(app.UserID, 10))
	}

	uq := url.Values{}
	uq.Set("select", "id,username,display_name,phone,role,status,created_at,updated_at")
	uq.Set("id", "in.("+strings.Join(ids, ",")+")")

	var users []models.Account
	if err := s.DB.Select(ctx, "app_user", uq, &users); err != nil {
		return nil, err
	}
	byID := make(map[int64]models.Account, len(users))
	for _, u := range users {
		byID[u.ID] = u
	}

	for _, app := range apps {
		view := models.ApplicationView{Application: app}
		if u, ok := byID[app.UserID]; ok {
			view.Username = u.Username
			view.DisplayName = u.DisplayName
			view.Phone = u.Phone
		}
		views = append(views, view)
	}
	return views, nil
}

// ReviewApplication 审批申请，通过时授予页面权限。
func (s *Service) ReviewApplication(ctx context.Context, appID, reviewerID int64, approve bool, note string, pageKeys []string) (*models.Application, error) {
	if approve && len(pageKeys) == 0 {
		keys, err := s.presetKeys(ctx, "基础版")
		if err != nil {
			return nil, err
		}
		pageKeys = keys
	}

	body := map[string]any{
		"p_application_id": appID,
		"p_reviewer":       reviewerID,
		"p_approve":        approve,
		"p_note":           note,
		"p_page_keys":      pageKeys,
	}

	var app models.Application
	if err := s.DB.RPC(ctx, "review_application", body, &app); err != nil {
		if strings.Contains(strings.ToUpper(err.Error()), "APPLICATION_NOT_PENDING") {
			return nil, ErrNotPending
		}
		return nil, err
	}

	if s.InvalidatePageCache != nil {
		s.InvalidatePageCache(app.UserID)
	}
	return &app, nil
}

// ListUsers 返回用户列表（含页面权限与微信绑定状态）。
func (s *Service) ListUsers(ctx context.Context, keyword, status string) ([]models.UserView, error) {
	q := url.Values{}
	q.Set("select", accountColumns)
	q.Set("order", "created_at.desc")
	if status != "" {
		q.Set("status", "eq."+status)
	}
	if kw := sanitizeKeyword(keyword); kw != "" {
		q.Set("or", "(username.ilike.*"+kw+"*,display_name.ilike.*"+kw+"*)")
	}

	var users []models.Account
	if err := s.DB.Select(ctx, "app_user", q, &users); err != nil {
		return nil, err
	}
	views := make([]models.UserView, 0, len(users))
	if len(users) == 0 {
		return views, nil
	}

	ids := make([]string, 0, len(users))
	for _, u := range users {
		ids = append(ids, strconv.FormatInt(u.ID, 10))
	}
	idFilter := "in.(" + strings.Join(ids, ",") + ")"

	pq := url.Values{}
	pq.Set("select", "user_id,page_key")
	pq.Set("user_id", idFilter)
	var grants []models.UserPage
	if err := s.DB.Select(ctx, "user_page", pq, &grants); err != nil {
		return nil, err
	}
	pageMap := make(map[int64][]string)
	for _, g := range grants {
		pageMap[g.UserID] = append(pageMap[g.UserID], g.PageKey)
	}

	wq := url.Values{}
	wq.Set("select", "user_id")
	wq.Set("user_id", idFilter)
	var bindings []models.UserWeChat
	if err := s.DB.Select(ctx, "user_wechat", wq, &bindings); err != nil {
		return nil, err
	}
	bound := make(map[int64]bool, len(bindings))
	for _, b := range bindings {
		bound[b.UserID] = true
	}

	for _, u := range users {
		keys := pageMap[u.ID]
		if keys == nil {
			keys = []string{}
		}
		views = append(views, models.UserView{
			Account:     u,
			PageKeys:    keys,
			WeChatBound: bound[u.ID],
		})
	}
	return views, nil
}

// ReplacePages 覆盖某用户的页面权限。
func (s *Service) ReplacePages(ctx context.Context, userID, grantorID int64, pageKeys []string) error {
	target, err := s.AccountByID(ctx, userID)
	if err != nil {
		return err
	}
	if target.Role == "admin" {
		return ErrInvalidStatus
	}

	body := map[string]any{
		"p_user_id":   userID,
		"p_grantor":   grantorID,
		"p_page_keys": pageKeys,
	}
	if err := s.DB.RPC(ctx, "replace_user_pages", body, nil); err != nil {
		return err
	}
	if s.InvalidatePageCache != nil {
		s.InvalidatePageCache(userID)
	}
	return nil
}

// SetUserStatus 停用或恢复账号。
func (s *Service) SetUserStatus(ctx context.Context, userID, actorID int64, status string) (*models.Account, error) {
	if status != "active" && status != "disabled" {
		return nil, ErrInvalidStatus
	}

	body := map[string]any{
		"p_user_id": userID,
		"p_actor":   actorID,
		"p_status":  status,
	}
	var account models.Account
	if err := s.DB.RPC(ctx, "set_user_status", body, &account); err != nil {
		if strings.Contains(strings.ToUpper(err.Error()), "USER_NOT_FOUND_OR_ADMIN") {
			return nil, ErrNotFound
		}
		if strings.Contains(strings.ToUpper(err.Error()), "INVALID_STATUS") {
			return nil, ErrInvalidStatus
		}
		return nil, err
	}

	if s.InvalidatePageCache != nil {
		s.InvalidatePageCache(userID)
	}
	return &account, nil
}

func (s *Service) presetKeys(ctx context.Context, name string) ([]string, error) {
	q := url.Values{}
	q.Set("select", "page_keys")
	q.Set("name", "eq."+name)
	q.Set("limit", "1")

	var rows []models.Preset
	if err := s.DB.Select(ctx, "permission_preset", q, &rows); err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return []string{}, nil
	}
	return rows[0].PageKeys, nil
}

func sanitizeKeyword(raw string) string {
	raw = strings.TrimSpace(raw)
	replacer := strings.NewReplacer(",", " ", "(", " ", ")", " ", "*", " ", "%", " ")
	return strings.TrimSpace(replacer.Replace(raw))
}
