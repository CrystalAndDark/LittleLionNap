package controllers

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
)

// InitApiRouters registers the API endpoints shared by web and mini program clients.
func InitApiRouters(e *gin.Engine) {
	e.GET("/health", Health)
	e.GET("/api/health", Health)
	e.GET("/api/hello", Hello)
}

// Health returns a fixed payload for CloudRun readiness and smoke checks.
func Health(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"status":  "ok",
		"service": "littlelion-api",
	})
}

// Hello returns a minimal business response without echoing headers or environment variables.
func Hello(c *gin.Context) {
	from := c.Query("from")
	if from == "" {
		from = "unknown"
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Hello from Go backend on CloudBase",
		"from":    from,
		"time":    time.Now().UTC().Format(time.RFC3339),
	})
}
