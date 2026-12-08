package config

import (
	"crypto/rand"
	"encoding/hex"
	"log"
	"os"
	"strings"
)

// Config 汇总服务运行所需的全部环境变量。
type Config struct {
	EnvID         string
	APIKey        string
	PGRestURL     string
	JWTSecret     []byte
	AdminUsername string
	AdminPassword string
	WeChatAppID   string
	WeChatSecret  string
	CORSOrigins   []string
}

// Load 读取环境变量并给出安全默认值。
func Load() Config {
	cfg := Config{
		EnvID:         env("CLOUDBASE_ENV_ID", "oral-bobcat-d3g0je43i4e350ca8"),
		APIKey:        os.Getenv("CLOUDBASE_API_KEY"),
		PGRestURL:     strings.TrimSpace(os.Getenv("PG_REST_BASE_URL")),
		AdminUsername: strings.ToLower(env("ADMIN_USERNAME", "admin")),
		AdminPassword: os.Getenv("ADMIN_PASSWORD"),
		WeChatAppID:   os.Getenv("WECHAT_APPID"),
		WeChatSecret:  os.Getenv("WECHAT_SECRET"),
		CORSOrigins:   splitList(env("CORS_ORIGINS", "*")),
	}

	secret := os.Getenv("JWT_SECRET")
	if secret == "" {
		buf := make([]byte, 32)
		if _, err := rand.Read(buf); err != nil {
			log.Fatalf("生成 JWT 临时密钥失败: %v", err)
		}
		secret = hex.EncodeToString(buf)
		log.Println("[WARN] JWT_SECRET 未配置，已生成临时密钥；服务重启后已签发的 token 将失效")
	}
	cfg.JWTSecret = []byte(secret)

	if cfg.APIKey == "" {
		log.Println("[WARN] CLOUDBASE_API_KEY 未配置，账号与权限接口将返回 503")
	}
	if cfg.WeChatAppID == "" || cfg.WeChatSecret == "" {
		log.Println("[WARN] WECHAT_APPID / WECHAT_SECRET 未配置，微信绑定与微信登录不可用")
	}
	return cfg
}

func env(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func splitList(raw string) []string {
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if v := strings.TrimSpace(p); v != "" {
			out = append(out, v)
		}
	}
	if len(out) == 0 {
		return []string{"*"}
	}
	return out
}
