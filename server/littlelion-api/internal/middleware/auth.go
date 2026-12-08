package middleware

import (
	"context"
	"net/http"
	"net/url"
	"strconv"
	"sync"
	"time"

	"cloudrun-gin/internal/auth"
	"cloudrun-gin/internal/models"
	"cloudrun-gin/internal/pgrest"

	"github.com/gin-gonic/gin"
)

const (
	ctxAccount = "account"
	ctxPages   = "pages"
)

type pageEntry struct {
	keys    map[string]bool
	expires time.Time
}

// Authenticator 负责解析 token、加载账号与页面权限，并暴露后续守卫。
type Authenticator struct {
	db     *pgrest.Client
	secret []byte

	mu    sync.Mutex
	cache map[int64]pageEntry
}

// New 创建鉴权组件。
func New(db *pgrest.Client, secret []byte) *Authenticator {
	return &Authenticator{db: db, secret: secret, cache: make(map[int64]pageEntry)}
}

// Invalidate 清除某用户的页面权限缓存（本实例）。
func (a *Authenticator) Invalidate(userID int64) {
	a.mu.Lock()
	defer a.mu.Unlock()
	delete(a.cache, userID)
}

// RequireAuth 校验 token，并把账号与页面权限写入上下文。
func (a *Authenticator) RequireAuth() gin.HandlerFunc {
	return func(c *gin.Context) {
		if !a.db.Enabled() {
			abort(c, http.StatusServiceUnavailable, "DB_NOT_CONFIGURED", "数据库未配置")
			return
		}

		raw, err := auth.BearerToken(c.GetHeader("Authorization"))
		if err != nil {
			abort(c, http.StatusUnauthorized, "UNAUTHORIZED", "请先登录")
			return
		}

		claims, err := auth.Parse(a.secret, raw)
		if err != nil {
			if err == auth.ErrExpiredToken {
				abort(c, http.StatusUnauthorized, "SESSION_EXPIRED", "登录已过期，请重新登录")
				return
			}
			abort(c, http.StatusUnauthorized, "UNAUTHORIZED", "请先登录")
			return
		}

		userID, err := strconv.ParseInt(claims.Sub, 10, 64)
		if err != nil {
			abort(c, http.StatusUnauthorized, "UNAUTHORIZED", "请先登录")
			return
		}

		account, err := a.loadAccount(c.Request.Context(), userID)
		if err != nil {
			if err == pgrest.ErrNoRows {
				abort(c, http.StatusUnauthorized, "UNAUTHORIZED", "请先登录")
				return
			}
			abort(c, http.StatusBadGateway, "DB_UNAVAILABLE", "数据库暂不可用")
			return
		}
		if account.TokenVersion != claims.TV {
			abort(c, http.StatusUnauthorized, "SESSION_EXPIRED", "登录已失效，请重新登录")
			return
		}
		if account.Status == "disabled" {
			abort(c, http.StatusForbidden, "ACCOUNT_DISABLED", "账号已停用，请联系管理员")
			return
		}

		pages, err := a.loadPages(c.Request.Context(), account)
		if err != nil {
			abort(c, http.StatusBadGateway, "DB_UNAVAILABLE", "数据库暂不可用")
			return
		}

		c.Set(ctxAccount, account)
		c.Set(ctxPages, pages)
		c.Next()
	}
}

// RequireActive 要求账号已通过审核（管理员直接放行）。
func RequireActive() gin.HandlerFunc {
	return func(c *gin.Context) {
		account := Account(c)
		if account == nil {
			abort(c, http.StatusUnauthorized, "UNAUTHORIZED", "请先登录")
			return
		}
		if account.Role == "admin" || account.Status == "active" {
			c.Next()
			return
		}
		switch account.Status {
		case "pending":
			abort(c, http.StatusForbidden, "ACCOUNT_PENDING", "账号正在审核中")
		case "rejected":
			abort(c, http.StatusForbidden, "ACCOUNT_REJECTED", "申请未通过")
		default:
			abort(c, http.StatusForbidden, "ACCOUNT_INACTIVE", "账号不可用")
		}
	}
}

// RequireAdmin 要求管理员角色。
func RequireAdmin() gin.HandlerFunc {
	return func(c *gin.Context) {
		account := Account(c)
		if account == nil {
			abort(c, http.StatusUnauthorized, "UNAUTHORIZED", "请先登录")
			return
		}
		if account.Role != "admin" {
			abort(c, http.StatusForbidden, "FORBIDDEN", "需要管理员权限")
			return
		}
		c.Next()
	}
}

// RequirePage 要求拥有指定页面权限。
func (a *Authenticator) RequirePage(key string) gin.HandlerFunc {
	return func(c *gin.Context) {
		account := Account(c)
		if account == nil {
			abort(c, http.StatusUnauthorized, "UNAUTHORIZED", "请先登录")
			return
		}
		if account.Role == "admin" {
			c.Next()
			return
		}
		pages, _ := c.Get(ctxPages)
		if allowed, ok := pages.(map[string]bool); ok && allowed[key] {
			c.Next()
			return
		}
		abort(c, http.StatusForbidden, "FORBIDDEN", "无权限访问该页面")
	}
}

// Account 从上下文读取当前账号。
func Account(c *gin.Context) *models.Account {
	value, ok := c.Get(ctxAccount)
	if !ok {
		return nil
	}
	account, _ := value.(*models.Account)
	return account
}

func (a *Authenticator) loadAccount(ctx context.Context, userID int64) (*models.Account, error) {
	q := url.Values{}
	q.Set("select", "id,username,phone,display_name,role,status,token_version,created_at,updated_at,last_login_at")
	q.Set("id", "eq."+strconv.FormatInt(userID, 10))
	q.Set("limit", "1")

	var rows []models.Account
	if err := a.db.Select(ctx, "app_user", q, &rows); err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, pgrest.ErrNoRows
	}
	return &rows[0], nil
}

func (a *Authenticator) loadPages(ctx context.Context, account *models.Account) (map[string]bool, error) {
	if account.Role == "admin" {
		return map[string]bool{}, nil
	}

	now := time.Now()
	a.mu.Lock()
	entry, ok := a.cache[account.ID]
	a.mu.Unlock()
	if ok && entry.expires.After(now) {
		return entry.keys, nil
	}

	q := url.Values{}
	q.Set("select", "page_key")
	q.Set("user_id", "eq."+strconv.FormatInt(account.ID, 10))

	var rows []models.UserPage
	if err := a.db.Select(ctx, "user_page", q, &rows); err != nil {
		return nil, err
	}
	keys := make(map[string]bool, len(rows))
	for _, r := range rows {
		keys[r.PageKey] = true
	}

	a.mu.Lock()
	a.cache[account.ID] = pageEntry{keys: keys, expires: now.Add(30 * time.Second)}
	a.mu.Unlock()
	return keys, nil
}

func abort(c *gin.Context, status int, code, message string) {
	c.AbortWithStatusJSON(status, gin.H{"code": code, "message": message})
}
