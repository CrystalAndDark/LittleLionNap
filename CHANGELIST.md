# CHANGELIST

本文件记录项目的每一次迭代变更，按时间倒序排列（最新在最上方）。

维护规则：

- 每次迭代完成后立即追加一条记录，不得事后补写或省略。
- 时间格式固定为 `YYYY-MM-DD HH:mm`，使用本地时间。
- 每条记录必须包含：迭代编号、变更标题、变更类型、具体修改内容（写到文件/模块级别）、验证情况。
- 变更类型取值：`新增` / `优化` / `修复` / `重构` / `文档` / `配置` / `部署`。
- 与 `doc/` 下同编号的需求/产品/技术文档保持编号一致，便于追溯。

---

## 2026-12-08 21:32 — 迭代 #01 修复：小程序登录网络异常排查

**变更类型**：修复 / 文档

**更新内容**：

- `miniprogram/utils/api.js`：
  - 新增 `littlelion_api_base` 本地缓存覆盖接口地址（`wx.setStorageSync`），无需改代码即可在线上/局域网之间切换；请求时实时读取。
  - `fail` 回调打印 `[api] 路径 请求失败：<errMsg>，当前地址：<地址>`，便于区分域名校验、地址错误与后端未启动。
  - 网络失败提示改为「网络异常，请检查接口地址、域名校验或后端是否已启动」。
- `MINIPROGRAM_DEBUG.md` 新增 5.1 节「不改代码临时切换地址」与对应排查行。

**验证**：

- 小程序 IDE 编译 0 诊断（5 个页面）。
- 未实机验证请求；本次为定位能力增强，登录网络异常的直接原因是 `config.js` 仍指向旧线上地址（`/api/auth/*` 实测 404），且开发者工具未跳过域名校验，请求未到达后端。

---

## 2026-12-08 20:50 — 迭代 #01 新增一键启动本地联调脚本

**变更类型**：新增 / 配置 / 文档

**更新内容**：

- 新增 `scripts/dev.ps1`：一键编译并启动 Go API、启动 Vite，等待健康检查通过后输出地址；可选调用微信开发者工具 CLI 打开 `miniprogram`。
  - 已在运行的 8080 / 5173 服务自动复用，不重复启动。
  - 支持 `-NoMp` 跳过小程序；`PG_REST_BASE_URL` 环境变量切换本地 PostgreSQL（自动读取 `local-pg-key.local`）。
  - 日志拆分为 `scripts/.logs/api.out.log`、`api.err.log`、`web.out.log`、`web.err.log`。
  - 退出时按 Windows PID 执行 `taskkill /F /T` 清理进程树。
- 新增 `scripts/dev.cmd`：双击入口，带 `-ExecutionPolicy Bypass` 并透传参数。
- `.gitignore` 增加 `scripts/.logs/`、`scripts/.bin/`。
- `README.md` 与 `LOCAL_DEVELOPMENT.md` 更新为脚本启动方式与参数说明。

**验证**：

- `dev.ps1` 通过 PowerShell 解析（语法 0 错误），已保存为 UTF-8 BOM。
- 以 `-NoMp` 实际运行：脚本完成 Go 编译、启动 API 与 Vite，`/api/health` 返回 ok、`:5173` 返回 200；日志与端口符合预期。
- 停止后 8080 / 5173 均释放。
- 未验证项：微信开发者工具 CLI 自动打开（需要本机工具已开启服务端口）、`Ctrl+C` 触发的 finally 清理（当前以 `taskkill` 实现）。

---

## 2026-12-08 20:40 — 迭代 #01 支持本地 PostgreSQL 开发

**变更类型**：新增 / 配置 / 文档

**更新内容**：

- 后端支持自定义 PG 网关地址：
  - `internal/config/config.go` 新增 `PGRestURL`（读 `PG_REST_BASE_URL`）。
  - `internal/pgrest/client.go` 新增 `NewWithBaseURL`，`New` 复用该构造函数。
  - `main.go` 在配置了 `PG_REST_BASE_URL` 时使用自定义地址并打印日志，未配置时仍走 CloudBase 网关。
- 新增 `local-dev/init-roles.sql`：创建 `anon`、`authenticated`、`service_role`（BYPASSRLS）与 `authenticator`，授予角色切换与 schema 使用权限，可重复执行。
- 新增 `local-dev/postgrest.conf`：本地 PostgREST 连接、schema、anon 角色、JWT 密钥（35 字符，满足 PostgREST 要求）与 3000 端口。
- `LOCAL_DEVELOPMENT.md` 新增第 12 节「本地 PostgreSQL 模式」：安装 PostgreSQL 16、建库建角色、导入 `schema.sql`、下载并启动 PostgREST v16.7、生成 `service_role` token、以 `PG_REST_BASE_URL` 启动后端、重置本地库、切回云端与注意事项；启动清单补充本地模式检查项。

**验证**：

- `gofmt`、`go vet ./...`、`go build ./...` 通过。
- 未在本机安装 PostgreSQL/PostgREST，本地链路未实际启动验证；云端模式未改动，仍按原命令运行。

**后续**：

- 安装 PostgreSQL 16 与 PostgREST 后，按 `LOCAL_DEVELOPMENT.md` 第 12 节逐条验证并补充实测结果。

---

## 2026-12-08 20:37 — 迭代 #01 文档补充：本地开发与数据库调试指南

**变更类型**：文档

**更新内容**：

- 新增根目录 `LOCAL_DEVELOPMENT.md`：CloudBase PG（SHARED）访问方式与限制、环境准备、API Key 获取与保存、Go API/Web 启动命令、登录验证、MCP 与 curl 数据库查询、测试数据造数与清理、管理员密码重置、表结构变更流程、常见问题与启动清单。
- `README.md` 的「本地开发」增加指引链接。

**验证**：文档中的端口、环境 ID、端点、环境变量与当前代码一致；未涉及代码改动。

---

## 2026-12-08 20:36 — 迭代 #01 文档补充：小程序真机联调指南

**变更类型**：文档

**更新内容**：

- 新增根目录 `MINIPROGRAM_DEBUG.md`，记录路线 A（本地后端 + 真机调试）完整步骤：启动 Go API、获取局域网 IP、放行 Windows 8080 端口、手机验证 `/api/health`、修改 `miniprogram/config.js`、开发者工具勾选跳过域名校验、启动真机调试、注册→审批→授权联调顺序、常见报错对照、收尾与安全提醒。
- `README.md` 的「小程序说明」增加指引链接。

**验证**：文档与当前代码/端口一致（API `:8080`、Web `:5173`、AppID、管理员用户名）；未涉及代码改动，无需构建。

---

## 2026-12-08 20:31 — 迭代 #01 登录与权限模块

**变更类型**：新增 / 文档 / 配置

**更新内容**：

- 文档（编号 01）：
  - `doc/01-requirements/01-登录与权限模块.md`：角色、状态机、业务规则、验收标准。
  - `doc/02-web-product/01-登录与权限模块-web.md`：页面路由、ASCII 原型、交互与状态覆盖。
  - `doc/03-miniprogram-product/01-登录与权限模块-mp.md`：小程序页面、微信绑定时序、原型。
  - `doc/04-tech-design/01-登录与权限模块-tech.md`：PG 网关架构、接口、鉴权、风险与验证计划。
- SQL：
  - `doc/05-sql-changes/schema.sql`（全量建库）与 `doc/05-sql-changes/01-登录与权限模块.sql`。
  - 新增表 `app_user`、`account_application`、`page`、`user_page`、`permission_preset`、`user_wechat`、`audit_log`；函数 `register_user`、`review_application`、`replace_user_pages`、`set_user_status`；种子 5 个页面权限点与 2 个模板。
  - 已在环境执行（远程 MCP 云模式不支持 applyMigration 的本地文件步骤，使用 `execute + allowDdlViaExecute`，未写入迁移历史）。
- 后端 `server/littlelion-api/`：
  - 新增 `internal/config`、`internal/pgrest`（PG 网关客户端）、`internal/auth`（bcrypt、HS256 JWT、登录限速）、`internal/middleware`（token、状态、管理员、页面权限守卫与 30 秒页面缓存）。
  - `internal/service` 实现注册、登录、`/me`、审批、授权、停用、微信绑定与微信登录；`internal/controllers` 提供 `/api/auth/*` 与 `/api/admin/*`。
  - `main.go` 支持 CORS 白名单、启动引导管理员；删除硬编码 `/api/users` 示例。
- Web `src/`：
  - 新增 `lib/api.ts`、`auth/AuthContext.tsx`、`components/guards.tsx`、`ui.tsx`。
  - 新增登录、注册申请、审核中、工作台、账号审核、用户权限、403 页面，重写 `App.tsx` 与 `Navbar.tsx` 菜单过滤。
  - `vite.config.ts` 增加 `/api` 代理；开发环境默认直连 `http://127.0.0.1:8080`。
- 小程序 `miniprogram/`：
  - 新增 `utils/api.js` 与登录、注册申请、审核中、我的页面，重写首页；`app.json` 注册 5 个页面，新增全局样式。
  - 支持 `wx.login` 微信绑定、微信一键登录、解绑与 401 清理登录态。
- 配置：
  - 新建服务端 API Key（`keyId` 以 `YnN6` 开头，仅存本地 `.pg-key.local`，已被 `*.local` 忽略）。
  - 管理员账号 `admin` 已由服务启动引导创建，密码取自 `ADMIN_PASSWORD`。

**验证**：

- `go vet ./...`、`go build ./...` 通过；`npm run build`、`npm run lint` 通过。
- 接口联调通过：注册 201 → 待审登录 200（无页面）→ 管理员审批并授权 → 同一 token `/me` 变为 active 且拿到页面 → 普通账号访问管理接口 403 → 停用后 `/me` 401 → 重复注册 409。
- 浏览器实测：管理员登录、审批弹窗勾选并授予 3 个页面、列表刷新与 Toast；普通账号仅见「工作台」菜单，直访 `/admin/users` 跳转 403。
- 小程序使用 IDE 编译 0 诊断（5 个页面），JS/JSON 语法检查通过。

**未验证 / 后续**：

- 微信绑定需配置 `WECHAT_APPID` / `WECHAT_SECRET`，当前环境未配置，接口按 503 返回。
- 小程序真机与线上 API 未联调；Go API 与 Web 尚未重新部署到 CloudRun/静态托管。

---

## 2026-12-08 20:09 — 迭代 #1 明确 SQL 变更目录结构

**变更类型**：文档

**更新内容**：

- `CODEBUDDY.md` 新增 `### SQL changes layout (doc/05-sql-changes/)` 小节：
  - `doc/05-sql-changes/schema.sql` 为项目唯一全量建库脚本，始终等于当前完整结构，可在空库直接执行；每次结构变更同步更新，禁止出现 `schema_v2.sql` 等版本化副本。
  - 每次迭代的结构变更生成一个增量文件 `NN-<需求名称>.sql`，编号与需求编号一致，仅含本次变更及回滚、影响说明。
  - 无结构变更时不新增 SQL 文件，改为在需求/技术文档与变更记录中写明“无 SQL 变更”。
  - 增量文件与 `schema.sql` 结果必须一致，出现偏差按缺陷处理。
- 目录布局、文档表格、硬性规则及质量门禁第 7 条同步补充上述约束。

**验证**：`CODEBUDDY.md` 已包含 SQL 目录小节与 `schema.sql` 行条目，规则间无冲突。

---

## 2026-12-08 19:55 — 迭代 #0 建立文档与变更记录规范

**变更类型**：文档 / 配置

**更新内容**：

- 新增 `doc/` 文档工作流规范（写入 `CODEBUDDY.md`）：
  - `doc/` 下固定六个分类目录：`01-requirements`、`02-web-product`、`03-miniprogram-product`、`04-tech-design`、`05-sql-changes`、`06-bug-records`。
  - 每次迭代从 `01` 起递增编号，同一需求的各类文档共用同一编号。
  - 提需求后先生成需求文档与产品文档，产品文档必须内嵌 Markdown 原型图（代码块线框图或 Mermaid）。
- 在 `CODEBUDDY.md` 质量门禁中新增第 7 条：检查文档是否按编号生成。
- 新增本文件 `CHANGELIST.md`，用于记录后续每次迭代的变更。

**验证**：`CODEBUDDY.md` 已包含 `## Documentation Workflow (mandatory)` 章节，`CHANGELIST.md` 与 `doc/` 均在项目根目录存在。
