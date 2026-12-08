package controllers

import (
	"cloudrun-gin/internal/middleware"

	"github.com/gin-gonic/gin"
)

// InitAuthRouters 注册登录、注册与微信绑定路由。
func InitAuthRouters(e *gin.Engine, h *AuthController, a *middleware.Authenticator) {
	group := e.Group("/api/auth")

	group.POST("/register", h.Register)
	group.POST("/login", h.Login)
	group.POST("/wechat/login", h.WeChatLogin)

	group.GET("/me", a.RequireAuth(), h.Me)
	group.POST("/logout", a.RequireAuth(), h.Logout)
	group.POST("/wechat/bind", a.RequireAuth(), middleware.RequireActive(), h.BindWeChat)
	group.DELETE("/wechat/bind", a.RequireAuth(), middleware.RequireActive(), h.UnbindWeChat)
}

// InitAdminRouters 注册管理端路由，全部要求管理员身份。
func InitAdminRouters(e *gin.Engine, h *AdminController, a *middleware.Authenticator) {
	group := e.Group("/api/admin", a.RequireAuth(), middleware.RequireActive(), middleware.RequireAdmin())

	group.GET("/applications", h.Applications)
	group.POST("/applications/:id/review", h.Review)
	group.GET("/users", h.Users)
	group.PUT("/users/:id/pages", h.ReplacePages)
	group.PATCH("/users/:id/status", h.SetStatus)
	group.GET("/pages", h.Pages)
	group.GET("/presets", h.Presets)
}
