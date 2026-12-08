package service

import (
	"context"
	"errors"
	"net/url"
	"strconv"
	"strings"
	"time"

	"cloudrun-gin/internal/auth"
	"cloudrun-gin/internal/models"
	"cloudrun-gin/internal/pgrest"
)

// 业务错误，控制器按类型映射 HTTP 状态码。
var (
	ErrNotFound           = errors.New("not found")
	ErrConflict           = errors.New("conflict")
	ErrInvalidCredentials = errors.New("invalid credentials")
	ErrAccountDisabled    = errors.New("account disabled")
	ErrNotPending         = errors.New("application not pending")
	ErrNotBound           = errors.New("wechat not bound")
	ErrWeChatNotConfig    = errors.New("wechat not configured")
	ErrInvalidCode        = errors.New("invalid wechat code")
	ErrInvalidStatus      = errors.New("invalid status")
)

const accountColumns = "id,username,phone,display_name,role,status,token_version,created_at,updated_at,last_login_at"

// Service 承载账号、申请、权限与微信绑定业务。
type Service struct {
	DB                  *pgrest.Client
	JWTSecret           []byte
	WeChatAppID         string
	WeChatSecret        string
	InvalidatePageCache func(userID int64)
}

// RegisterInput 是注册申请入参（已通过基础校验）。
type RegisterInput struct {
	Username    string
	Password    string
	Phone       string
	DisplayName string
	ChildName   string
	ChildGrade  string
	Reason      string
}

// Register 创建待审核账号与申请单（单次 RPC，保证原子性）。
func (s *Service) Register(ctx context.Context, in RegisterInput) (*models.Account, error) {
	hash, err := auth.HashPassword(in.Password)
	if err != nil {
		return nil, err
	}

	body := map[string]any{
		"p_username":      in.Username,
		"p_phone":         in.Phone,
		"p_password_hash": hash,
		"p_display_name":  in.DisplayName,
		"p_child_name":    in.ChildName,
		"p_child_grade":   in.ChildGrade,
		"p_reason":        in.Reason,
	}
	var account models.Account
	if err := s.DB.RPC(ctx, "register_user", body, &account); err != nil {
		if pgrest.IsConflict(err) {
			return nil, ErrConflict
		}
		return nil, err
	}
	return &account, nil
}

// Login 校验账号密码并签发 token。
func (s *Service) Login(ctx context.Context, username, password string) (*models.Account, string, []string, error) {
	q := url.Values{}
	q.Set("select", accountColumns+",password_hash")
	q.Set("username", "eq."+strings.ToLower(strings.TrimSpace(username)))
	q.Set("limit", "1")

	var rows []models.AuthRow
	if err := s.DB.Select(ctx, "app_user", q, &rows); err != nil {
		return nil, "", nil, err
	}
	if len(rows) == 0 {
		return nil, "", nil, ErrInvalidCredentials
	}

	row := rows[0]
	if !auth.VerifyPassword(row.PasswordHash, password) {
		return nil, "", nil, ErrInvalidCredentials
	}
	if row.Status == "disabled" {
		return nil, "", nil, ErrAccountDisabled
	}

	token, err := auth.Sign(s.JWTSecret, row.ID, row.Role, row.TokenVersion)
	if err != nil {
		return nil, "", nil, err
	}

	pages, err := s.PagesFor(ctx, &row.Account)
	if err != nil {
		return nil, "", nil, err
	}

	s.touchLogin(ctx, row.ID)
	account := row.Account
	return &account, token, pages, nil
}

// Me 返回当前账号、页面权限与申请状态。
func (s *Service) Me(ctx context.Context, userID int64) (*models.Me, error) {
	account, err := s.AccountByID(ctx, userID)
	if err != nil {
		return nil, err
	}

	pages, err := s.PagesFor(ctx, account)
	if err != nil {
		return nil, err
	}

	bound, err := s.WeChatBound(ctx, userID)
	if err != nil {
		return nil, err
	}

	app, err := s.LatestApplication(ctx, userID)
	if err != nil {
		return nil, err
	}

	return &models.Me{Account: *account, Pages: pages, WeChatBound: bound, Application: app}, nil
}

// AccountByID 按 ID 读取账号（不含密码哈希）。
func (s *Service) AccountByID(ctx context.Context, id int64) (*models.Account, error) {
	q := url.Values{}
	q.Set("select", accountColumns)
	q.Set("id", "eq."+strconv.FormatInt(id, 10))
	q.Set("limit", "1")

	var rows []models.Account
	if err := s.DB.Select(ctx, "app_user", q, &rows); err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, ErrNotFound
	}
	return &rows[0], nil
}

// PagesFor 返回账号的页面权限；管理员返回全部页面。
func (s *Service) PagesFor(ctx context.Context, account *models.Account) ([]string, error) {
	if account.Role == "admin" {
		pages, err := s.ListPages(ctx)
		if err != nil {
			return nil, err
		}
		keys := make([]string, 0, len(pages))
		for _, p := range pages {
			keys = append(keys, p.Key)
		}
		return keys, nil
	}

	q := url.Values{}
	q.Set("select", "page_key")
	q.Set("user_id", "eq."+strconv.FormatInt(account.ID, 10))
	q.Set("order", "page_key.asc")

	var rows []models.UserPage
	if err := s.DB.Select(ctx, "user_page", q, &rows); err != nil {
		return nil, err
	}
	keys := make([]string, 0, len(rows))
	for _, r := range rows {
		keys = append(keys, r.PageKey)
	}
	return keys, nil
}

// ListPages 返回全部页面权限点。
func (s *Service) ListPages(ctx context.Context) ([]models.Page, error) {
	q := url.Values{}
	q.Set("select", "key,platform,name,route,grp,sort")
	q.Set("order", "sort.asc,key.asc")

	var pages []models.Page
	if err := s.DB.Select(ctx, "page", q, &pages); err != nil {
		return nil, err
	}
	return pages, nil
}

// ListPresets 返回权限模板。
func (s *Service) ListPresets(ctx context.Context) ([]models.Preset, error) {
	q := url.Values{}
	q.Set("select", "id,name,page_keys")
	q.Set("order", "id.asc")

	var presets []models.Preset
	if err := s.DB.Select(ctx, "permission_preset", q, &presets); err != nil {
		return nil, err
	}
	return presets, nil
}

// LatestApplication 返回该账号最近一条申请。
func (s *Service) LatestApplication(ctx context.Context, userID int64) (*models.Application, error) {
	q := url.Values{}
	q.Set("select", "id,user_id,child_name,child_grade,reason,status,review_note,reviewed_by,reviewed_at,created_at")
	q.Set("user_id", "eq."+strconv.FormatInt(userID, 10))
	q.Set("order", "created_at.desc")
	q.Set("limit", "1")

	var rows []models.Application
	if err := s.DB.Select(ctx, "account_application", q, &rows); err != nil {
		if pgrest.IsNotFound(err) {
			return nil, nil
		}
		return nil, err
	}
	if len(rows) == 0 {
		return nil, nil
	}
	return &rows[0], nil
}

func (s *Service) touchLogin(ctx context.Context, userID int64) {
	q := url.Values{}
	q.Set("id", "eq."+strconv.FormatInt(userID, 10))
	body := map[string]any{"last_login_at": time.Now().UTC().Format(time.RFC3339)}
	_ = s.DB.Patch(ctx, "app_user", q, body, nil)
}

// WeChatBound 判断账号是否已绑定微信。
func (s *Service) WeChatBound(ctx context.Context, userID int64) (bool, error) {
	q := url.Values{}
	q.Set("select", "user_id")
	q.Set("user_id", "eq."+strconv.FormatInt(userID, 10))
	q.Set("limit", "1")

	var rows []models.UserWeChat
	if err := s.DB.Select(ctx, "user_wechat", q, &rows); err != nil {
		if pgrest.IsNotFound(err) {
			return false, nil
		}
		return false, err
	}
	return len(rows) > 0, nil
}
