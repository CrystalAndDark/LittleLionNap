package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"log"
	"net/http"
	"time"

	"cloudrun-gin/internal/config"
	"cloudrun-gin/internal/controllers"
	"cloudrun-gin/internal/middleware"
	"cloudrun-gin/internal/pgrest"
	"cloudrun-gin/internal/routes"
	"cloudrun-gin/internal/service"

	"github.com/gin-gonic/gin"
)

func corsMiddleware(origins []string) gin.HandlerFunc {
	allowAll := false
	allowed := make(map[string]bool, len(origins))
	for _, o := range origins {
		if o == "*" {
			allowAll = true
		}
		allowed[o] = true
	}

	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		if allowAll {
			c.Header("Access-Control-Allow-Origin", "*")
		} else if origin != "" && allowed[origin] {
			c.Header("Access-Control-Allow-Origin", origin)
			c.Header("Vary", "Origin")
		}
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Content-Type, Authorization")
		c.Header("Access-Control-Max-Age", "600")

		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}

		c.Next()
	}
}

func bootstrapAdmin(svc *service.Service, cfg config.Config) {
	if !svc.DB.Enabled() {
		log.Println("[WARN] 未配置数据库，跳过管理员引导")
		return
	}

	password := cfg.AdminPassword
	generated := false
	if password == "" {
		buf := make([]byte, 12)
		if _, err := rand.Read(buf); err != nil {
			log.Printf("[ERROR] 生成管理员初始密码失败: %v", err)
			return
		}
		password = hex.EncodeToString(buf)
		generated = true
	}

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	created, err := svc.EnsureAdmin(ctx, cfg.AdminUsername, password)
	if err != nil {
		log.Printf("[ERROR] 管理员初始化失败: %v", err)
		return
	}
	if !created {
		log.Printf("[INFO] 管理员账号已存在，用户名为 %s", cfg.AdminUsername)
		return
	}
	if generated {
		log.Printf("[INIT] 已创建管理员 %s，初始密码 %s，请登录后妥善保管", cfg.AdminUsername, password)
		return
	}
	log.Printf("[INIT] 已使用 ADMIN_PASSWORD 创建管理员 %s", cfg.AdminUsername)
}

func main() {
	cfg := config.Load()

	db := pgrest.New(cfg.EnvID, cfg.APIKey)
	if cfg.PGRestURL != "" {
		db = pgrest.NewWithBaseURL(cfg.PGRestURL, cfg.APIKey)
		log.Printf("[INFO] 使用自定义 PG 网关: %s", cfg.PGRestURL)
	}
	svc := &service.Service{
		DB:           db,
		JWTSecret:    cfg.JWTSecret,
		WeChatAppID:  cfg.WeChatAppID,
		WeChatSecret: cfg.WeChatSecret,
	}
	authn := middleware.New(db, cfg.JWTSecret)
	svc.InvalidatePageCache = authn.Invalidate

	bootstrapAdmin(svc, cfg)

	router := gin.Default()
	router.Use(corsMiddleware(cfg.CORSOrigins))

	// 加载全局视图文件
	router.LoadHTMLGlob("static/html/*")

	routes.InitRoutes(router, routes.Deps{
		Auth:  controllers.NewAuthController(svc),
		Admin: controllers.NewAdminController(svc),
		Authn: authn,
	})

	router.Run(":8080")
}
