# 01 登录与权限模块 技术文档

| 项 | 内容 |
|---|---|
| 文档编号 | 01（技术） |
| 关联需求 | `doc/01-requirements/01-登录与权限模块.md` |
| 环境 | `oral-bobcat-d3g0je43i4e350ca8`（ap-shanghai，PG 模式） |
| 更新时间 | 2026-12-08 20:20 |

## 1. 现状与约束

- `server/littlelion-api`：Gin 骨架，`/api/users` 返回硬编码数据，无数据库、无鉴权。
- `src/`：React 模板，仅用 CloudBase JS SDK 做登录态探测；`Navbar` 为静态链接。
- `miniprogram/`：单页 `pages/index/index`，通过 `wx.request` 调用 Go API。
- CloudBase PG 实例 `postgres-qtla95jc` 为 **SHARED** 形态：只有 SDK / 网关访问，没有 TCP host，Go 不能使用 `database/sql` 直连。
- 已验证链路：`https://<envId>.api.tcloudbasegateway.com/v1/rdb/rest/<table>` + `Authorization: Bearer <API Key>` 可访问，API Key 映射 `service_role`，绕过 RLS。

## 2. 总体架构

```
React Web ──┐
            ├── HTTP + JWT ──▶ Go API (CloudRun) ── Bearer API Key ──▶ PG REST 网关 ──▶ PostgreSQL
小程序 ─────┘                        │
                                     └─ 内存缓存（用户 + 页面权限，TTL 30s）
```

设计取舍：

- **不让前端直连数据库**：登录判定、审批、授权、页面校验必须在服务端，前端只持有 JWT。
- **Go 通过 PG REST 网关访问**：适配 SHARED 实例；使用 `service_role` API Key，RLS 对匿名直连保持默认拒绝。
- **不引入 CloudBase 内置认证**：与自建审批流程、页面权限、微信绑定模型不一致，避免两套账号体系。
- **JWT 只用标准库实现 HS256**：避免额外依赖（Golang 模块缓存已有 `x/crypto`，bcrypt 直接使用）。

## 3. 数据模型

详见 `doc/05-sql-changes/schema.sql`。

| 表 | 作用 | 关键约束 |
|---|---|---|
| `app_user` | 账号、角色、状态、密码哈希 | `username` 唯一（小写存储），`role in (admin,user)` |
| `account_application` | 申请与审批历史 | 同一用户仅一张 `pending`（部分唯一索引） |
| `page` | 页面权限点 | `key` 主键，`platform in (web,mp)` |
| `user_page` | 用户 → 页面授权 | 主键 `(user_id, page_key)` |
| `permission_preset` | 权限模板 | `page_keys text[]` |
| `user_wechat` | 微信绑定 | `openid` 唯一，`user_id` 唯一 |
| `audit_log` | 审计 | 只追加 |

数据库函数（PostgREST RPC，保证多表写入原子性）：

- `register_user(...)`：建账号 + 建申请单。
- `review_application(app_id, reviewer, approve, note, page_keys[])`：审批 + 状态迁移 + 授权 + 审计。
- `replace_user_pages(user_id, grantor, page_keys[])`：覆盖授权 + 版本递增。
- `set_user_status(user_id, actor, status)`：停用/恢复 + 版本递增。

## 4. 后端结构

```
server/littlelion-api/
├── main.go                     # 启动、路由、CORS、配置
├── internal/config/config.go   # 环境变量
├── internal/pgrest/client.go   # REST 查询封装 + 错误映射
├── internal/models/models.go   # 结构体
├── internal/auth/token.go      # HS256 签发/校验、bcrypt、限速
├── internal/middleware/auth.go # RequireAuth / RequireActive / RequireAdmin / RequirePage
├── internal/service/           # 业务：账号、审批、权限、微信
├── internal/controllers/       # 路由与 HTTP 出入参
```

关键约定：

- 所有 REST 查询显式 `select=`，避免返回 `password_hash`；密码哈希只在登录内部查询。
- 错误映射：PostgREST `PGRST116`（0 行）→ 404；`23505` → 409；其余 → 502/500，响应不泄漏 SQL。
- 权限缓存：`map[userID]{user, pages, expireAt}`，写操作后按 userID 删除；token 版本不一致视为失效。

## 5. 鉴权与权限

JWT payload：

```json
{ "sub": "12", "role": "user", "tv": 3, "iat": 1796730000, "exp": 1796773200 }
```

- 有效期 12 小时；`HS256` 密钥来自 `JWT_SECRET`，缺失时启动生成随机密钥并告警（重启后旧 token 失效）。
- 每次请求校验签名与过期 → 实时读取账号（保证状态与令牌版本最新）→ 页面权限命中 30 秒内存缓存。
- `token_version` 仅在停用/恢复账号时递增，用于强制旧 token 失效；审批与页面授权不递增，避免把用户踢下线。
- 中间件：
  - `RequireAuth`：仅要求有效 token。
  - `RequireActive`：`status == active` 或 `role == admin`。
  - `RequireAdmin`：`role == admin`。
  - `RequirePage(key)`：管理员直接放行，其余查 `user_page`。
- 前端守卫只做体验，后端才是权限边界；未授权接口统一返回 `403 {"code":"FORBIDDEN","message":"无权限访问"}`。

## 6. 接口清单

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | `/api/auth/register` | 公开 | 注册 + 申请 |
| POST | `/api/auth/login` | 公开 | 账号密码登录 |
| GET | `/api/auth/me` | Token | 当前用户、状态、页面权限、微信绑定 |
| POST | `/api/auth/logout` | Token | 无状态登出（前端清 token，后端记录审计） |
| POST | `/api/auth/wechat/bind` | Active | `{code}` 绑定微信 |
| DELETE | `/api/auth/wechat/bind` | Active | 解绑 |
| POST | `/api/auth/wechat/login` | 公开 | `{code}` 微信登录，未绑定返回 404 `NOT_BOUND` |
| GET | `/api/admin/applications?status=` | Admin | 申请列表（含账号与孩子信息） |
| POST | `/api/admin/applications/:id/review` | Admin | `{approve, note, page_keys}` |
| GET | `/api/admin/users?q=&status=` | Admin | 用户列表（含页面权限） |
| PUT | `/api/admin/users/:id/pages` | Admin | `{page_keys}` 覆盖授权 |
| PATCH | `/api/admin/users/:id/status` | Admin | `{status: active|disabled}` |
| GET | `/api/admin/pages` | Admin | 页面清单 |
| GET | `/api/admin/presets` | Admin | 权限模板 |
| GET | `/api/health` | 公开 | 健康检查（保留） |

统一响应：成功为业务对象；失败为 `{code, message}`，HTTP 状态对应 400/401/403/404/409/429/500/503。

## 7. 微信绑定

- 小程序 `wx.login` 取 `code` → `POST /api/auth/wechat/login|bind`。
- 服务端调用 `https://api.weixin.qq.com/sns/jscode2session?appid=&secret=&js_code=&grant_type=authorization_code`。
- 配置 `WECHAT_APPID` / `WECHAT_SECRET`；缺失时绑定与微信登录返回 503 `WECHAT_NOT_CONFIGURED`，账号密码登录不受影响。
- 绑定写入 `user_wechat`，唯一约束冲突 → 409「该微信已绑定其他账号」。
- 微信登录只返回 token，权限仍按账号本身计算。

## 8. 配置项

| 变量 | 必需 | 说明 |
|---|---|---|
| `CLOUDBASE_ENV_ID` | 是 | 默认 `oral-bobcat-d3g0je43i4e350ca8` |
| `CLOUDBASE_API_KEY` | 是 | `service_role` API Key，仅服务端持有 |
| `JWT_SECRET` | 生产必需 | 缺失时随机生成并告警 |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | 首次启动 | 无管理员时创建，默认 `admin` / 部署时注入 |
| `WECHAT_APPID` / `WECHAT_SECRET` | 绑定需要 | 小程序 `wxe8394f6f336c3c45` |
| `CORS_ORIGINS` | 可选 | 默认 `*`，生产收敛到站点域名 |

本地开发：`server/littlelion-api/.env.local`（已被 `.gitignore` 的 `*.local` 覆盖）。

## 9. 迁移与部署顺序

1. `doc/05-sql-changes/schema.sql` 落到环境。本期通过 MCP `managePgDatabase(action="execute", allowDdlViaExecute=true)` 执行（远程 MCP 的 `applyMigration` 依赖本地文件系统，云模式下不可用，因此未写入迁移历史；后续有本地 CLI 时用 `cloudbase/migrations` 补一条基线）。
2. Go API 配好环境变量后部署 CloudRun，启动时自动引导管理员。
3. Web 构建部署，配置 `VITE_API_BASE_URL`。
4. 小程序补 `request` 合法域名，导入开发者工具验证。

## 10. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| PG REST 无跨请求事务 | 审批部分成功 | 多表写入收敛到数据库函数，单次 RPC |
| REST 无类型检查 | 字段拼写错误 | 集中常量 + 冒烟脚本验证每个接口 |
| API Key 泄漏 | 可绕过全部权限 | 只存服务端环境变量，定期轮换；前端永不使用 |
| 权限缓存过期窗口 | 30s 内旧权限可用 | 写操作主动清缓存并递增版本；高危操作（停用）立即刷新 |
| WeChat 域名未配置 | 小程序请求失败 | 部署清单中列为必须步骤 |
| 无自动化小程序构建 | 回归风险 | 手工清单：登录/申请/审核/绑定/权限拒绝 5 条路径 |

## 11. 验证计划

- 静态：`go vet ./...`、`go build ./...`、`npm run build`、`npm run lint`。
- 接口冒烟（部署后）：注册 → 登录（pending）→ 管理员审批 → 家长登录（active）→ 越权访问 403 → 停用后 401。
- 数据库：`select count(*) from page` 应等于种子数量；管理员 `role=admin` 唯一。
- 小程序：开发者工具编译 + 真机预览待环境具备后补测（本期记录为未验证项）。
