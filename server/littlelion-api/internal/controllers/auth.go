package controllers

import (
	"net/http"
	"regexp"
	"strings"
	"time"

	"cloudrun-gin/internal/auth"
	"cloudrun-gin/internal/middleware"
	"cloudrun-gin/internal/service"

	"github.com/gin-gonic/gin"
)

var (
	usernamePattern = regexp.MustCompile(`^[a-zA-Z0-9_]{3,32}$`)
	phonePattern    = regexp.MustCompile(`^1[0-9]{10}$`)
)

// AuthController 处理注册、登录与微信绑定。
type AuthController struct {
	svc     *service.Service
	limiter *auth.Limiter
}

// NewAuthController 构造认证控制器。
func NewAuthController(svc *service.Service) *AuthController {
	return &AuthController{svc: svc, limiter: auth.NewLimiter(10*time.Minute, 5)}
}

type registerRequest struct {
	Username    string `json:"username"`
	Password    string `json:"password"`
	Phone       string `json:"phone"`
	DisplayName string `json:"display_name"`
	ChildName   string `json:"child_name"`
	ChildGrade  string `json:"child_grade"`
	Reason      string `json:"reason"`
}

// Register 处理家长注册与申请提交。
func (h *AuthController) Register(c *gin.Context) {
	var req registerRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		abort(c, http.StatusBadRequest, "INVALID_BODY", "请求格式不正确")
		return
	}

	req.Username = strings.ToLower(strings.TrimSpace(req.Username))
	req.DisplayName = strings.TrimSpace(req.DisplayName)
	req.Phone = strings.TrimSpace(req.Phone)

	if !usernamePattern.MatchString(req.Username) {
		abort(c, http.StatusBadRequest, "INVALID_USERNAME", "用户名需为 3-32 位字母、数字或下划线")
		return
	}
	if len(req.Password) < 8 || len(req.Password) > 64 {
		abort(c, http.StatusBadRequest, "INVALID_PASSWORD", "密码长度需为 8-64 位")
		return
	}
	if req.DisplayName == "" {
		abort(c, http.StatusBadRequest, "INVALID_DISPLAY_NAME", "请填写昵称")
		return
	}
	if req.Phone != "" && !phonePattern.MatchString(req.Phone) {
		abort(c, http.StatusBadRequest, "INVALID_PHONE", "手机号格式不正确")
		return
	}

	account, err := h.svc.Register(c.Request.Context(), service.RegisterInput{
		Username:    req.Username,
		Password:    req.Password,
		Phone:       req.Phone,
		DisplayName: req.DisplayName,
		ChildName:   strings.TrimSpace(req.ChildName),
		ChildGrade:  strings.TrimSpace(req.ChildGrade),
		Reason:      strings.TrimSpace(req.Reason),
	})
	if err != nil {
		if err == service.ErrConflict {
			abort(c, http.StatusConflict, "USERNAME_TAKEN", "该用户名已被使用")
			return
		}
		respondServiceError(c, err)
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"account": account,
		"message": "申请已提交，等待管理员审核",
	})
}

type loginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

// Login 校验账号密码并返回 token。
func (h *AuthController) Login(c *gin.Context) {
	var req loginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		abort(c, http.StatusBadRequest, "INVALID_BODY", "请求格式不正确")
		return
	}

	req.Username = strings.ToLower(strings.TrimSpace(req.Username))
	if req.Username == "" || req.Password == "" {
		abort(c, http.StatusBadRequest, "INVALID_BODY", "请输入用户名与密码")
		return
	}

	key := req.Username + "|" + c.ClientIP()
	if !h.limiter.Allow(key) {
		abort(c, http.StatusTooManyRequests, "TOO_MANY_ATTEMPTS", "尝试次数过多，请 10 分钟后再试")
		return
	}

	account, token, pages, err := h.svc.Login(c.Request.Context(), req.Username, req.Password)
	if err != nil {
		if err == service.ErrInvalidCredentials {
			h.limiter.Fail(key)
		}
		respondServiceError(c, err)
		return
	}
	h.limiter.Reset(key)

	c.JSON(http.StatusOK, gin.H{
		"token":   token,
		"account": account,
		"pages":   pages,
	})
}

// Me 返回当前登录账号的完整状态。
func (h *AuthController) Me(c *gin.Context) {
	account := middleware.Account(c)
	if account == nil {
		abort(c, http.StatusUnauthorized, "UNAUTHORIZED", "请先登录")
		return
	}

	me, err := h.svc.Me(c.Request.Context(), account.ID)
	if err != nil {
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, me)
}

// Logout 为无状态登出，客户端清除 token 即可。
func (h *AuthController) Logout(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

type wechatCodeRequest struct {
	Code string `json:"code"`
}

// BindWeChat 绑定当前账号的微信。
func (h *AuthController) BindWeChat(c *gin.Context) {
	account := middleware.Account(c)
	if account == nil {
		abort(c, http.StatusUnauthorized, "UNAUTHORIZED", "请先登录")
		return
	}

	var req wechatCodeRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.Code == "" {
		abort(c, http.StatusBadRequest, "INVALID_BODY", "缺少微信 code")
		return
	}

	if err := h.svc.BindWeChat(c.Request.Context(), account.ID, req.Code); err != nil {
		if err == service.ErrConflict {
			abort(c, http.StatusConflict, "WECHAT_TAKEN", "该微信已绑定其他账号")
			return
		}
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// UnbindWeChat 解除微信绑定。
func (h *AuthController) UnbindWeChat(c *gin.Context) {
	account := middleware.Account(c)
	if account == nil {
		abort(c, http.StatusUnauthorized, "UNAUTHORIZED", "请先登录")
		return
	}
	if err := h.svc.UnbindWeChat(c.Request.Context(), account.ID); err != nil {
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// WeChatLogin 用微信 code 登录已绑定账号。
func (h *AuthController) WeChatLogin(c *gin.Context) {
	var req wechatCodeRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.Code == "" {
		abort(c, http.StatusBadRequest, "INVALID_BODY", "缺少微信 code")
		return
	}

	account, token, pages, err := h.svc.WeChatLogin(c.Request.Context(), req.Code)
	if err != nil {
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"token":   token,
		"account": account,
		"pages":   pages,
	})
}
