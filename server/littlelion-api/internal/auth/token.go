package auth

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
)

// Claims 是自定义 JWT 的载荷。
type Claims struct {
	Sub  string `json:"sub"`
	Role string `json:"role"`
	TV   int    `json:"tv"`
	Iat  int64  `json:"iat"`
	Exp  int64  `json:"exp"`
}

var (
	// ErrInvalidToken 表示签名、结构或声明不合法。
	ErrInvalidToken = errors.New("invalid token")
	// ErrExpiredToken 表示 token 已过期。
	ErrExpiredToken = errors.New("token expired")
)

const tokenTTL = 12 * time.Hour

type header struct {
	Alg string `json:"alg"`
	Typ string `json:"typ"`
}

// Sign 使用 HS256 签发 token。标准库实现，避免额外依赖。
func Sign(secret []byte, userID int64, role string, tokenVersion int) (string, error) {
	now := time.Now()
	claims := Claims{
		Sub:  strconv.FormatInt(userID, 10),
		Role: role,
		TV:   tokenVersion,
		Iat:  now.Unix(),
		Exp:  now.Add(tokenTTL).Unix(),
	}

	head, err := json.Marshal(header{Alg: "HS256", Typ: "JWT"})
	if err != nil {
		return "", err
	}
	payload, err := json.Marshal(claims)
	if err != nil {
		return "", err
	}

	unsigned := base64.RawURLEncoding.EncodeToString(head) + "." +
		base64.RawURLEncoding.EncodeToString(payload)
	sig := sign(secret, unsigned)
	return unsigned + "." + sig, nil
}

// Parse 校验 token 并返回声明。
func Parse(secret []byte, token string) (*Claims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return nil, ErrInvalidToken
	}

	unsigned := parts[0] + "." + parts[1]
	expected := sign(secret, unsigned)
	if !hmac.Equal([]byte(expected), []byte(parts[2])) {
		return nil, ErrInvalidToken
	}

	raw, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, ErrInvalidToken
	}
	var claims Claims
	if err := json.Unmarshal(raw, &claims); err != nil {
		return nil, ErrInvalidToken
	}
	if claims.Exp <= time.Now().Unix() {
		return nil, ErrExpiredToken
	}
	if _, err := strconv.ParseInt(claims.Sub, 10, 64); err != nil {
		return nil, ErrInvalidToken
	}
	return &claims, nil
}

func sign(secret []byte, data string) string {
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(data))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

// BearerToken 从 Authorization 头中取出 token。
func BearerToken(headerValue string) (string, error) {
	if headerValue == "" {
		return "", fmt.Errorf("missing authorization header")
	}
	fields := strings.Fields(headerValue)
	if len(fields) != 2 || !strings.EqualFold(fields[0], "Bearer") {
		return "", fmt.Errorf("invalid authorization header")
	}
	return fields[1], nil
}
