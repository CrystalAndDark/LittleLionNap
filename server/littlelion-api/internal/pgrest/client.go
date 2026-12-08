package pgrest

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// ErrNoRows 表示查询没有命中任何数据。
var ErrNoRows = errors.New("no rows")

// Client 通过 CloudBase PG 网关（PostgREST 兼容）访问数据库。
// CloudBase PG 的 SHARED 实例没有 TCP 入口，后端只能走这条 HTTP 通道。
type Client struct {
	baseURL string
	apiKey  string
	http    *http.Client
}

// Error 是网关返回的结构化错误。
type Error struct {
	Status  int
	Code    string
	Message string
}

func (e *Error) Error() string {
	return fmt.Sprintf("pgrest %d %s: %s", e.Status, e.Code, e.Message)
}

// New 创建客户端。envID 形如 oral-bobcat-xxxx。
func New(envID, apiKey string) *Client {
	return NewWithBaseURL(fmt.Sprintf("https://%s.api.tcloudbasegateway.com/v1/rdb/rest", envID), apiKey)
}

// NewWithBaseURL 使用自定义网关地址（例如本地 PostgREST）。
func NewWithBaseURL(baseURL, apiKey string) *Client {
	return &Client{
		baseURL: strings.TrimRight(strings.TrimSpace(baseURL), "/"),
		apiKey:  apiKey,
		http:    &http.Client{Timeout: 15 * time.Second},
	}
}

// Enabled 表示是否配置了可用的数据库凭据。
func (c *Client) Enabled() bool { return c.apiKey != "" }

// Select 读取多行数据，q 至少需要包含 select 字段。out 必须是指针。
func (c *Client) Select(ctx context.Context, table string, q url.Values, out any) error {
	return c.do(ctx, http.MethodGet, "/"+table, q, nil, out)
}

// Insert 写入一行并返回写入结果（需要 out 时）。
func (c *Client) Insert(ctx context.Context, table string, body any, out any) error {
	return c.do(ctx, http.MethodPost, "/"+table, nil, body, out)
}

// InsertOne 写入一行并解码首条结果。
func (c *Client) InsertOne(ctx context.Context, table string, body any, out any) error {
	var rows []json.RawMessage
	if err := c.Insert(ctx, table, body, &rows); err != nil {
		return err
	}
	if len(rows) == 0 {
		return ErrNoRows
	}
	return json.Unmarshal(rows[0], out)
}

// Patch 按条件更新，条件放在 q 中（如 id=eq.1）。
func (c *Client) Patch(ctx context.Context, table string, q url.Values, body any, out any) error {
	return c.do(ctx, http.MethodPatch, "/"+table, q, body, out)
}

// Delete 按条件删除。
func (c *Client) Delete(ctx context.Context, table string, q url.Values) error {
	return c.do(ctx, http.MethodDelete, "/"+table, q, nil, nil)
}

// RPC 调用数据库函数。
func (c *Client) RPC(ctx context.Context, fn string, body any, out any) error {
	return c.do(ctx, http.MethodPost, "/rpc/"+fn, nil, body, out)
}

func (c *Client) do(ctx context.Context, method, path string, q url.Values, body any, out any) error {
	if !c.Enabled() {
		return &Error{Status: http.StatusServiceUnavailable, Code: "DB_NOT_CONFIGURED", Message: "数据库未配置"}
	}

	endpoint := c.baseURL + path
	if len(q) > 0 {
		endpoint += "?" + q.Encode()
	}

	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(raw)
	}

	req, err := http.NewRequestWithContext(ctx, method, endpoint, reader)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+c.apiKey)
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Prefer", "return=representation")
	}

	resp, err := c.http.Do(req)
	if err != nil {
		return &Error{Status: http.StatusBadGateway, Code: "UPSTREAM_UNAVAILABLE", Message: err.Error()}
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return err
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		apiErr := &Error{Status: resp.StatusCode, Message: strings.TrimSpace(string(raw))}
		var payload struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		}
		if json.Unmarshal(raw, &payload) == nil && payload.Code != "" {
			apiErr.Code = payload.Code
			if payload.Message != "" {
				apiErr.Message = payload.Message
			}
		}
		return apiErr
	}

	if out == nil || len(bytes.TrimSpace(raw)) == 0 {
		return nil
	}
	return json.Unmarshal(raw, out)
}

// IsNotFound 判断是否为“没有数据”。
func IsNotFound(err error) bool {
	var apiErr *Error
	if !asError(err, &apiErr) {
		return false
	}
	return apiErr.Status == http.StatusNotFound ||
		apiErr.Code == "PGRST116" ||
		strings.Contains(apiErr.Message, "no rows")
}

// IsConflict 判断是否为唯一约束冲突。
func IsConflict(err error) bool {
	var apiErr *Error
	if !asError(err, &apiErr) {
		return false
	}
	return apiErr.Status == http.StatusConflict || apiErr.Code == "23505"
}

func asError(err error, target **Error) bool {
	for err != nil {
		if e, ok := err.(*Error); ok {
			*target = e
			return true
		}
		type unwrapper interface{ Unwrap() error }
		u, ok := err.(unwrapper)
		if !ok {
			return false
		}
		err = u.Unwrap()
	}
	return false
}
