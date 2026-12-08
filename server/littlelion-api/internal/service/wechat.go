package service

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"time"

	"cloudrun-gin/internal/auth"
	"cloudrun-gin/internal/models"
	"cloudrun-gin/internal/pgrest"
)

type code2SessionResp struct {
	OpenID     string `json:"openid"`
	UnionID    string `json:"unionid"`
	SessionKey string `json:"session_key"`
	ErrCode    int    `json:"errcode"`
	ErrMsg     string `json:"errmsg"`
}

func (s *Service) code2Session(ctx context.Context, code string) (string, string, error) {
	if s.WeChatAppID == "" || s.WeChatSecret == "" {
		return "", "", ErrWeChatNotConfig
	}
	if code == "" {
		return "", "", ErrInvalidCode
	}

	q := url.Values{}
	q.Set("appid", s.WeChatAppID)
	q.Set("secret", s.WeChatSecret)
	q.Set("js_code", code)
	q.Set("grant_type", "authorization_code")

	endpoint := "https://api.weixin.qq.com/sns/jscode2session?" + q.Encode()
	client := &http.Client{Timeout: 10 * time.Second}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return "", "", err
	}
	resp, err := client.Do(req)
	if err != nil {
		return "", "", fmt.Errorf("wechat request failed: %w", err)
	}
	defer resp.Body.Close()

	var payload code2SessionResp
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return "", "", err
	}
	if payload.ErrCode != 0 || payload.OpenID == "" {
		return "", "", ErrInvalidCode
	}
	return payload.OpenID, payload.UnionID, nil
}

// BindWeChat 将当前账号与微信 openid 绑定。
func (s *Service) BindWeChat(ctx context.Context, userID int64, code string) error {
	openid, unionid, err := s.code2Session(ctx, code)
	if err != nil {
		return err
	}

	q := url.Values{}
	q.Set("select", "user_id,openid")
	q.Set("openid", "eq."+openid)
	q.Set("limit", "1")

	var existing []models.UserWeChat
	if err := s.DB.Select(ctx, "user_wechat", q, &existing); err != nil {
		if !pgrest.IsNotFound(err) {
			return err
		}
	}
	if len(existing) > 0 {
		if existing[0].UserID == userID {
			return nil
		}
		return ErrConflict
	}

	body := map[string]any{
		"user_id": userID,
		"openid":  openid,
		"unionid": unionid,
	}
	if err := s.DB.Insert(ctx, "user_wechat", body, nil); err != nil {
		if pgrest.IsConflict(err) {
			return ErrConflict
		}
		return err
	}

	s.audit(ctx, userID, "wechat.bind", "user_wechat", strconv.FormatInt(userID, 10))
	return nil
}

// UnbindWeChat 解除当前账号的微信绑定。
func (s *Service) UnbindWeChat(ctx context.Context, userID int64) error {
	q := url.Values{}
	q.Set("user_id", "eq."+strconv.FormatInt(userID, 10))
	if err := s.DB.Delete(ctx, "user_wechat", q); err != nil {
		return err
	}
	s.audit(ctx, userID, "wechat.unbind", "user_wechat", strconv.FormatInt(userID, 10))
	return nil
}

// WeChatLogin 用微信 code 登录已绑定账号。
func (s *Service) WeChatLogin(ctx context.Context, code string) (*models.Account, string, []string, error) {
	openid, _, err := s.code2Session(ctx, code)
	if err != nil {
		return nil, "", nil, err
	}

	q := url.Values{}
	q.Set("select", "user_id")
	q.Set("openid", "eq."+openid)
	q.Set("limit", "1")

	var bindings []models.UserWeChat
	if err := s.DB.Select(ctx, "user_wechat", q, &bindings); err != nil {
		if pgrest.IsNotFound(err) {
			return nil, "", nil, ErrNotBound
		}
		return nil, "", nil, err
	}
	if len(bindings) == 0 {
		return nil, "", nil, ErrNotBound
	}

	account, err := s.AccountByID(ctx, bindings[0].UserID)
	if err != nil {
		return nil, "", nil, err
	}
	if account.Status == "disabled" {
		return nil, "", nil, ErrAccountDisabled
	}

	token, err := auth.Sign(s.JWTSecret, account.ID, account.Role, account.TokenVersion)
	if err != nil {
		return nil, "", nil, err
	}
	pages, err := s.PagesFor(ctx, account)
	if err != nil {
		return nil, "", nil, err
	}
	s.touchLogin(ctx, account.ID)
	return account, token, pages, nil
}

func (s *Service) audit(ctx context.Context, actorID int64, action, targetType, targetID string) {
	body := map[string]any{
		"actor_id":    actorID,
		"action":      action,
		"target_type": targetType,
		"target_id":   targetID,
	}
	_ = s.DB.Insert(ctx, "audit_log", body, nil)
}
