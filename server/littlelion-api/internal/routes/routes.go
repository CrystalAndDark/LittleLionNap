package routes

import (
	"cloudrun-gin/internal/controllers"
	"cloudrun-gin/internal/middleware"

	"github.com/gin-gonic/gin"
)

// Deps 汇总路由层需要注入的依赖。
type Deps struct {
	Auth  *controllers.AuthController
	Admin *controllers.AdminController
	Authn *middleware.Authenticator
}

// InitRoutes 初始化全部路由规则。
func InitRoutes(router *gin.Engine, deps Deps) {
	controllers.InitWelcomeRouters(router)
	controllers.InitApiRouters(router)
	controllers.InitAuthRouters(router, deps.Auth, deps.Authn)
	controllers.InitAdminRouters(router, deps.Admin, deps.Authn)
}
