package main

import (
	"net/http"

	"cloudrun-gin/internal/routes"

	"github.com/gin-gonic/gin"
)

func corsMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Content-Type")

		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}

		c.Next()
	}
}

func main() {
	router := gin.Default()
	router.Use(corsMiddleware())

	// 加载全局视图文件
	router.LoadHTMLGlob("static/html/*")

	// 初始化路由
	routes.InitRoutes(router)

	// 运行服务器
	router.Run(":8080") // 监听并在 0.0.0.0:8080 上启动服务
}
