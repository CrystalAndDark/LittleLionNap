package models

import "time"

// Account 是可安全返回给客户端的账号信息（不含密码哈希）。
type Account struct {
	ID           int64      `json:"id"`
	Username     string     `json:"username"`
	Phone        string     `json:"phone"`
	DisplayName  string     `json:"display_name"`
	Role         string     `json:"role"`
	Status       string     `json:"status"`
	TokenVersion int        `json:"token_version"`
	CreatedAt    time.Time  `json:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at"`
	LastLoginAt  *time.Time `json:"last_login_at"`
}

// AuthRow 仅用于登录校验，包含密码哈希，绝不直接返回给客户端。
type AuthRow struct {
	Account
	PasswordHash string `json:"password_hash"`
}

// Application 是家长提交的账号申请。
type Application struct {
	ID         int64      `json:"id"`
	UserID     int64      `json:"user_id"`
	ChildName  string     `json:"child_name"`
	ChildGrade string     `json:"child_grade"`
	Reason     string     `json:"reason"`
	Status     string     `json:"status"`
	ReviewNote string     `json:"review_note"`
	ReviewedBy *int64     `json:"reviewed_by"`
	ReviewedAt *time.Time `json:"reviewed_at"`
	CreatedAt  time.Time  `json:"created_at"`
}

// Page 是一个页面权限点。
type Page struct {
	Key      string `json:"key"`
	Platform string `json:"platform"`
	Name     string `json:"name"`
	Route    string `json:"route"`
	Grp      string `json:"grp"`
	Sort     int    `json:"sort"`
}

// Preset 是审批时可选用的页面权限模板。
type Preset struct {
	ID       int64    `json:"id"`
	Name     string   `json:"name"`
	PageKeys []string `json:"page_keys"`
}

// UserPage 表示某用户被授予的单个页面权限。
type UserPage struct {
	UserID  int64  `json:"user_id"`
	PageKey string `json:"page_key"`
}

// UserWeChat 是微信 openid 与账号的绑定关系。
type UserWeChat struct {
	UserID  int64  `json:"user_id"`
	OpenID  string `json:"openid"`
	UnionID string `json:"unionid"`
}

// ApplicationView 在申请单上补齐申请人信息，用于管理端列表。
type ApplicationView struct {
	Application
	Username    string `json:"username"`
	DisplayName string `json:"display_name"`
	Phone       string `json:"phone"`
}

// UserView 是管理端用户列表项。
type UserView struct {
	Account
	PageKeys    []string `json:"page_keys"`
	WeChatBound bool     `json:"wechat_bound"`
}

// Me 是 /auth/me 的响应体。
type Me struct {
	Account     Account      `json:"account"`
	Pages       []string     `json:"pages"`
	WeChatBound bool         `json:"wechat_bound"`
	Application *Application `json:"application,omitempty"`
}
