package controllers

import (
	"net/http"
	"strconv"
	"strings"

	"cloudrun-gin/internal/middleware"
	"cloudrun-gin/internal/service"

	"github.com/gin-gonic/gin"
)

// AdminController 处理审批、用户与权限管理。
type AdminController struct {
	svc *service.Service
}

// NewAdminController 构造管理端控制器。
func NewAdminController(svc *service.Service) *AdminController {
	return &AdminController{svc: svc}
}

// Applications 返回申请列表。
func (h *AdminController) Applications(c *gin.Context) {
	status := strings.TrimSpace(c.Query("status"))
	if status == "all" {
		status = ""
	}
	if status != "" && status != "pending" && status != "approved" && status != "rejected" {
		abort(c, http.StatusBadRequest, "INVALID_STATUS", "状态不合法")
		return
	}

	items, err := h.svc.ListApplications(c.Request.Context(), status)
	if err != nil {
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": items})
}

type reviewRequest struct {
	Approve  bool     `json:"approve"`
	Note     string   `json:"note"`
	PageKeys []string `json:"page_keys"`
}

// Review 审批单条申请。
func (h *AdminController) Review(c *gin.Context) {
	admin := middleware.Account(c)
	appID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		abort(c, http.StatusBadRequest, "INVALID_ID", "申请编号不合法")
		return
	}

	var req reviewRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		abort(c, http.StatusBadRequest, "INVALID_BODY", "请求格式不正确")
		return
	}
	req.Note = strings.TrimSpace(req.Note)
	if !req.Approve && req.Note == "" {
		abort(c, http.StatusBadRequest, "NOTE_REQUIRED", "拒绝申请时请填写理由")
		return
	}

	app, err := h.svc.ReviewApplication(c.Request.Context(), appID, admin.ID, req.Approve, req.Note, req.PageKeys)
	if err != nil {
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"application": app})
}

// Users 返回用户列表及页面权限。
func (h *AdminController) Users(c *gin.Context) {
	keyword := c.Query("q")
	status := strings.TrimSpace(c.Query("status"))
	if status == "all" {
		status = ""
	}
	if status != "" && status != "pending" && status != "active" && status != "rejected" && status != "disabled" {
		abort(c, http.StatusBadRequest, "INVALID_STATUS", "状态不合法")
		return
	}

	items, err := h.svc.ListUsers(c.Request.Context(), keyword, status)
	if err != nil {
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": items})
}

type pagesRequest struct {
	PageKeys []string `json:"page_keys"`
}

// ReplacePages 覆盖某用户的页面权限。
func (h *AdminController) ReplacePages(c *gin.Context) {
	admin := middleware.Account(c)
	userID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		abort(c, http.StatusBadRequest, "INVALID_ID", "用户编号不合法")
		return
	}

	var req pagesRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		abort(c, http.StatusBadRequest, "INVALID_BODY", "请求格式不正确")
		return
	}

	if err := h.svc.ReplacePages(c.Request.Context(), userID, admin.ID, req.PageKeys); err != nil {
		if err == service.ErrInvalidStatus {
			abort(c, http.StatusBadRequest, "ADMIN_IMMUTABLE", "管理员账号无需配置页面权限")
			return
		}
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

type statusRequest struct {
	Status string `json:"status"`
}

// SetStatus 停用或恢复用户。
func (h *AdminController) SetStatus(c *gin.Context) {
	admin := middleware.Account(c)
	userID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		abort(c, http.StatusBadRequest, "INVALID_ID", "用户编号不合法")
		return
	}

	var req statusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		abort(c, http.StatusBadRequest, "INVALID_BODY", "请求格式不正确")
		return
	}

	account, err := h.svc.SetUserStatus(c.Request.Context(), userID, admin.ID, req.Status)
	if err != nil {
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"account": account})
}

// Pages 返回全部页面权限点。
func (h *AdminController) Pages(c *gin.Context) {
	items, err := h.svc.ListPages(c.Request.Context())
	if err != nil {
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": items})
}

// Presets 返回权限模板。
func (h *AdminController) Presets(c *gin.Context) {
	items, err := h.svc.ListPresets(c.Request.Context())
	if err != nil {
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": items})
}
