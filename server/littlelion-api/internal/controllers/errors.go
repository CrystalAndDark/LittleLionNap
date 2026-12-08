package controllers

import (
	"errors"
	"net/http"

	"cloudrun-gin/internal/pgrest"
	"cloudrun-gin/internal/service"

	"github.com/gin-gonic/gin"
)

// respondServiceError 把业务错误映射为统一的 HTTP 响应。
func respondServiceError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, service.ErrInvalidCredentials):
		abort(c, http.StatusUnauthorized, "INVALID_CREDENTIALS", "用户名或密码错误")
	case errors.Is(err, service.ErrAccountDisabled):
		abort(c, http.StatusForbidden, "ACCOUNT_DISABLED", "账号已停用，请联系管理员")
	case errors.Is(err, service.ErrConflict):
		abort(c, http.StatusConflict, "CONFLICT", "数据已存在，请检查后重试")
	case errors.Is(err, service.ErrNotFound):
		abort(c, http.StatusNotFound, "NOT_FOUND", "数据不存在")
	case errors.Is(err, service.ErrNotPending):
		abort(c, http.StatusConflict, "NOT_PENDING", "该申请已处理")
	case errors.Is(err, service.ErrNotBound):
		abort(c, http.StatusNotFound, "NOT_BOUND", "该微信尚未绑定账号")
	case errors.Is(err, service.ErrWeChatNotConfig):
		abort(c, http.StatusServiceUnavailable, "WECHAT_NOT_CONFIGURED", "微信能力未配置")
	case errors.Is(err, service.ErrInvalidCode):
		abort(c, http.StatusBadRequest, "INVALID_WECHAT_CODE", "微信登录凭证无效，请重试")
	case errors.Is(err, service.ErrInvalidStatus):
		abort(c, http.StatusBadRequest, "INVALID_STATUS", "状态不合法")
	default:
		var apiErr *pgrest.Error
		if errors.As(err, &apiErr) {
			status := apiErr.Status
			if status < 500 {
				status = http.StatusBadGateway
			}
			abort(c, status, "DB_UNAVAILABLE", "数据库暂不可用，请稍后重试")
			return
		}
		abort(c, http.StatusInternalServerError, "INTERNAL", "服务异常，请稍后重试")
	}
}

func abort(c *gin.Context, status int, code, message string) {
	c.JSON(status, gin.H{"code": code, "message": message})
}
