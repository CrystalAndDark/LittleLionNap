# 本地开发与数据库调试指南

适用场景：在本机启动 Go API 与 React Web，连接 CloudBase 云上 PostgreSQL 做功能开发、接口联调与数据排查。

## 0. 先理解数据库访问方式

本项目使用 CloudBase PG（环境 `oral-bobcat-d3g0je43i4e350ca8`，实例 `postgres-qtla95jc`），该实例是 **SHARED** 形态：

- **没有 TCP 入口**，不能用 `psql`、`DATABASE_URL`、DBeaver 直连；不要在这上面浪费时间。
- 后端通过 PG HTTP 网关访问：`https://<envId>.api.tcloudbasegateway.com/v1/rdb/rest/<表名>`，请求头 `Authorization: Bearer <API Key>`。
- 服务端使用 `service_role` 级别的 API Key（可绕过 RLS），只保存在本机；浏览器与小程序永远拿不到它。
- 表已开启 RLS 且没有给匿名角色策略，因此前端无法绕过 Go API 直接读写业务表。

数据库是**云端共享库**：本地调试写入的就是真实数据，测试造的数据要记得清理（见第 7 节）。

如果不想连云端库，可按第 12 节切换为**本地 PostgreSQL**，数据完全隔离、可随时重建。

## 1. 环境准备

| 组件 | 版本要求 | 验证命令 |
|---|---|---|
| Go | 1.22+ | `go version` |
| Node.js | 18+ | `node -v` |
| npm | 随 Node | `npm -v` |
| Git Bash | Windows 下执行本文命令 | — |

首次拉取代码后安装依赖：

```bash
cd d:/code/LittleLionNap
npm install
```

### 1.1 一键启动（推荐）

`scripts/dev.ps1` 会自动编译并启动 Go API、启动 Vite，可选打开微信开发者工具；已在运行的服务会直接复用，日志写在 `scripts/.logs/`。

```powershell
# 云上数据库（默认）
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev.ps1

# 不打开微信开发者工具
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev.ps1 -NoMp

# 本地 PostgreSQL（见第 12 节）
$env:PG_REST_BASE_URL = "http://127.0.0.1:3000"
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev.ps1
```

Windows 下可直接双击 `scripts\dev.cmd`（已带 `-ExecutionPolicy Bypass`，参数会透传，如 `dev.cmd -NoMp`）。

行为说明：

- 8080 / 5173 已有服务时跳过启动，直接复用；
- 启动失败会打印对应日志末尾并退出；
- `Ctrl+C` 停止由脚本启动的进程；
- `JWT_SECRET` 默认 `dev-secret-2026`，可用环境变量覆盖；
- `ADMIN_PASSWORD` 留空时仅在首次创建管理员时随机生成，密码写入 `scripts/.logs/api.out.log`（日志同时输出到控制台）；
- 脚本产物在 `scripts/.bin/` 与 `scripts/.logs/`，均已被 `.gitignore` 忽略。

## 2. 准备数据库凭据

本机应存在项目根目录的 `.pg-key.local`（内容是一整行 API Key，无换行）。`.gitignore` 中的 `*.local` 已覆盖它，不要提交、不要截图外发。

确认它可用：

```bash
cd d:/code/LittleLionNap
KEY=$(cat .pg-key.local)
curl -sS -H "Authorization: Bearer $KEY" \
  "https://oral-bobcat-d3g0je43i4e350ca8.api.tcloudbasegateway.com/v1/rdb/rest/page?select=key,name&order=sort"
```

返回页面种子数据即为正常；返回 `INVALID_CREDENTIALS` 说明 Key 失效或被删除。

若本机没有该文件，可通过以下任一方式重新获取（**创建后只显示一次，务必立刻保存**）：

- 控制台：`https://tcb.cloud.tencent.com/dev?envId=oral-bobcat-d3g0je43i4e350ca8#/env/apikey`
- 或让 AI 会话调用 MCP：`manageAppAuth(action="createApiKey", keyType="api_key")`

保存方式：

```bash
cd d:/code/LittleLionNap
printf '%s' '<粘贴 API Key>' > .pg-key.local
```

轮换密钥后旧的立即失效，需要同步更新 `.pg-key.local` 与 CloudRun 环境变量。

## 3. 启动 Go API

```bash
cd d:/code/LittleLionNap
CLOUDBASE_API_KEY="$(cat .pg-key.local)" \
JWT_SECRET="dev-secret-2026" \
ADMIN_PASSWORD="Admin@123456" \
go -C server/littlelion-api run .
```

参数说明：

| 变量 | 作用 | 备注 |
|---|---|---|
| `CLOUDBASE_API_KEY` | 访问 PG 网关 | 必填，缺失时账号接口返回 503 |
| `JWT_SECRET` | 签发/校验 token | 不配则每次启动随机生成，重启后旧 token 全失效 |
| `ADMIN_PASSWORD` | 首次创建管理员时使用 | 仅当库里没有管理员时生效 |
| `WECHAT_APPID` / `WECHAT_SECRET` | 微信绑定与微信登录 | 可选，不配则相关接口返回 503 |
| `CORS_ORIGINS` | 允许的前端来源 | 默认 `*`，生产应收敛 |
| `PG_REST_BASE_URL` | 自定义 PG 网关地址 | 本地模式填 `http://127.0.0.1:3000`；留空走 CloudBase 网关 |

启动成功标志：

```
Listening and serving HTTP on :8080
```

本机验证：

```bash
curl -sS http://127.0.0.1:8080/api/health
# {"service":"littlelion-api","status":"ok"}
```

> 已有管理员时 `ADMIN_PASSWORD` 不会覆盖旧密码。忘记密码见第 8 节。

## 4. 启动 Web

另开一个终端（Go API 保持运行）：

```bash
cd d:/code/LittleLionNap
npm run dev
```

- 地址：`http://127.0.0.1:5173`
- 开发模式默认请求 `http://127.0.0.1:8080`（可用 `VITE_DEV_API_BASE_URL` 覆盖），不依赖 `.env.local` 中的线上地址。
- 该地址下的登录 token 存储在浏览器 localStorage，换后端/JWT 密钥后 401 属正常，重新登录即可。

## 5. 登录与基础验证

1. 打开 `http://127.0.0.1:5173`，用管理员账号登录（用户名 `admin`）。
2. 应能看到「工作台 / 账号审核 / 用户与权限」三个菜单。
3. 也可直接验证接口：

```bash
curl -sS -X POST http://127.0.0.1:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"<管理员密码>"}'
```

返回含 `token`、`account`、`pages` 即为正常。

## 6. 数据库查看与排查

### 6.1 通过 MCP 只读查询

MCP 工具 `queryPgDatabase`：

```text
action = "sql"
sql    = "select id, username, role, status from app_user order by id"
```

常用排查 SQL：

```sql
-- 账号与状态
select id, username, display_name, role, status, token_version from app_user order by id;

-- 待审申请
select a.id, a.user_id, u.username, a.status, a.created_at
from account_application a join app_user u on u.id = a.user_id
where a.status = 'pending' order by a.created_at;

-- 某用户的页面权限
select u.username, up.page_key
from user_page up join app_user u on u.id = up.user_id
where u.username = 'admin' or true
order by u.username, up.page_key;

-- 最近的审计记录
select action, target_type, target_id, detail, created_at
from audit_log order by created_at desc limit 20;
```

写操作（`insert/update/delete`、DDL）用 `managePgDatabase(action="execute", confirm=true)`；不要在 `queryPgDatabase` 里执行写语句，会被拒绝。

### 6.2 通过 curl 走网关

```bash
cd d:/code/LittleLionNap
KEY=$(cat .pg-key.local)
BASE="https://oral-bobcat-d3g0je43i4e350ca8.api.tcloudbasegateway.com/v1/rdb/rest"

# 查询
curl -sS -H "Authorization: Bearer $KEY" "$BASE/app_user?select=id,username,status&order=id"

# 更新（示例：改昵称）
curl -sS -X PATCH "$BASE/app_user?id=eq.2" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{"display_name":"测试昵称"}'
```

### 6.3 表结构

以 `doc/05-sql-changes/schema.sql` 为准；核心表：`app_user`（账号）、`account_application`（申请/审批）、`page`（权限点）、`user_page`（授权）、`permission_preset`（模板）、`user_wechat`（微信绑定）、`audit_log`（审计）。

## 7. 造测试数据与清理

**推荐用接口造数据**，走完整业务链路：

```bash
# 注册一个待审账号
curl -sS -X POST http://127.0.0.1:8080/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"username":"test_parent_01","password":"Test@123456","display_name":"测试家长","child_name":"小狮子","child_grade":"一年级","reason":"本地联调"}'
```

然后在 Web 的「账号审核」里通过并授权。

清理时按用户名前缀删除（`app_user` 删除会级联申请与授权，但审计表的外键需要先置空）：

```sql
update audit_log set actor_id = null
where actor_id in (select id from app_user where username like 'test_%');

update account_application set reviewed_by = null
where reviewed_by in (select id from app_user where username like 'test_%');

delete from app_user where username like 'test_%';
```

这是破坏性操作，执行前先 `select` 确认命中范围。

## 8. 重置管理员密码

后端不会重置已有管理员。需要时先解除外键引用，再删除 `admin`，重启服务用新的 `ADMIN_PASSWORD` 重建：

```sql
update audit_log set actor_id = null where actor_id in (select id from app_user where username = 'admin');

update account_application set reviewed_by = null
where reviewed_by in (select id from app_user where username = 'admin');

delete from app_user where username = 'admin';
```

然后重新执行第 3 节启动命令（或带上新的 `ADMIN_PASSWORD` 重启）。管理员的页面权限由角色自动获得，不需要重建授权。

## 9. 表结构变更流程

1. 修改 `doc/05-sql-changes/schema.sql`，保持它始终等于当前最全结构。
2. 同一次改动里新增 `doc/05-sql-changes/NN-<需求名称>.sql` 记录本次增量（编号与需求一致）。
3. 在环境执行：
   - 远程 MCP 云模式不支持 `applyMigration`（依赖本地文件系统），使用 `managePgDatabase(action="execute", allowDdlViaExecute=true, confirm=true)`；
   - 本机装有 `tcb` CLI 时，优先走 `cloudbase/migrations` 迁移，保留历史。
4. 改完用 `queryPgDatabase` 确认对象与数据，再更新技术文档。

## 10. 常见问题

| 现象 | 原因与处理 |
|---|---|
| 账号接口返回 503 `DB_NOT_CONFIGURED` | 启动时没传 `CLOUDBASE_API_KEY` |
| `INVALID_CREDENTIALS` | API Key 失效、被轮换或复制不完整（含换行/空格） |
| 登录 500/502 `DB_UNAVAILABLE` | 网关不可达或 API Key 对应角色无权限；先用第 2 节 curl 验证 |
| 登录后立刻 401 | `JWT_SECRET` 变了（随机重启），重新登录 |
| `ADMIN_PASSWORD` 不生效 | 库里已有管理员，密码不会被覆盖，见第 8 节 |
| 8080 端口被占用 | `netstat -ano | findstr :8080` 找到并结束占用进程 |
| Web 请求打到线上接口 | 不在 `npm run dev` 下运行，或设置了 `VITE_API_BASE_URL` |
| 微信绑定 503 | 未配 `WECHAT_APPID` / `WECHAT_SECRET` |

## 11. 安全与收尾

- `.pg-key.local`、`JWT_SECRET`、`ADMIN_PASSWORD` 只用于本地，不入库、不提交、不外发。
- 本地调试用的 token 与线上不通用；切换环境后清除浏览器/localStorage 或小程序缓存。
- 结束开发：`Ctrl+C` 停止 Go API 与 Vite，确认没有后台进程占用 8080。
- 真机调试小程序见 `MINIPROGRAM_DEBUG.md`。

## 12. 本地 PostgreSQL 模式（可选）

默认连云端库；按本节可在本机跑一套完全隔离的数据库。后端仍然走 HTTP 网关，只是地址换成本地 PostgREST，业务代码无需改动。

### 12.1 安装 PostgreSQL

1. 用 EDB 安装包安装 PostgreSQL 16（安装时记住超级用户 `postgres` 的密码与端口，默认 5432），勾选 **Command Line Tools**。
2. 新开终端确认：
```bash
psql --version
```
若提示找不到命令，把 `C:\Program Files\PostgreSQL\16\bin` 加入 PATH，或临时使用完整路径。
3. 服务未启动时（管理员 PowerShell）：
```powershell
Get-Service postgresql*
Start-Service postgresql-x64-16
```

### 12.2 建库、建角色、导入结构

```bash
cd d:/code/LittleLionNap

# 建库
psql -U postgres -h 127.0.0.1 -d postgres -c "create database littlelion;"

# 建业务角色与 PostgREST 连接角色（可重复执行）
psql -U postgres -h 127.0.0.1 -d littlelion -f local-dev/init-roles.sql

# 导入全量建库脚本
psql -U postgres -h 127.0.0.1 -d littlelion -f doc/05-sql-changes/schema.sql
```

`init-roles.sql` 会创建 `anon`、`authenticated`、`service_role`（带 `BYPASSRLS`）与连接角色 `authenticator`，密码为 `localpass`，与 `local-dev/postgrest.conf` 对应。

### 12.3 安装并启动 PostgREST

1. 到 GitHub Releases 下载 `postgrest-v16.7-windows-x86-64.zip`（PostgREST v16.7），解压到例如 `C:\tools\postgrest`，把该目录加入 PATH 或用完整路径调用。
2. 在项目根目录启动（保持窗口打开）：
```bash
cd d:/code/LittleLionNap
postgrest local-dev/postgrest.conf
```
看到监听 3000 端口即就绪。

### 12.4 生成 service_role token

后端需要一个 `role=service_role` 的 JWT 作为 API Key，签名密钥必须等于 `postgrest.conf` 里的 `jwt-secret`：

```bash
cd d:/code/LittleLionNap
node -e "const c=require('crypto');const b=v=>Buffer.from(JSON.stringify(v)).toString('base64url');const h=b({alg:'HS256',typ:'JWT'});const p=b({role:'service_role',exp:Math.floor(Date.now()/1000)+315360000});console.log(h+'.'+p+'.'+c.createHmac('sha256','littlelion-local-dev-jwt-secret-2026').update(h+'.'+p).digest('base64url'))" | tr -d '\r\n' > local-pg-key.local
```

`local-pg-key.local` 已被 `*.local` 忽略，与云端用的 `.pg-key.local` 分开保存。

验证网关：

```bash
curl -sS -H "Authorization: Bearer $(cat local-pg-key.local)" \
  "http://127.0.0.1:3000/page?select=key,name&order=sort"
```

应返回 5 个页面权限点。

### 12.5 启动后端（指向本地网关）

```bash
cd d:/code/LittleLionNap
PG_REST_BASE_URL="http://127.0.0.1:3000" \
CLOUDBASE_API_KEY="$(cat local-pg-key.local)" \
JWT_SECRET="dev-secret-2026" \
ADMIN_PASSWORD="Admin@123456" \
go -C server/littlelion-api run .
```

启动日志会出现 `使用自定义 PG 网关: http://127.0.0.1:3000`。Web 启动方式不变，登录、审批、授权流程与云端模式完全相同。

> `JWT_SECRET`（应用登录 token）与 `jwt-secret`（PostgREST 校验网关键）是两个独立密钥，不要混用。

### 12.6 重置本地库

本地库可随时丢弃重建（演示、脏数据、改结构后最省事）：

```bash
psql -U postgres -h 127.0.0.1 -d postgres -c "drop database if exists littlelion;"
psql -U postgres -h 127.0.0.1 -d postgres -c "create database littlelion;"
psql -U postgres -h 127.0.0.1 -d littlelion -f local-dev/init-roles.sql
psql -U postgres -h 127.0.0.1 -d littlelion -f doc/05-sql-changes/schema.sql
```

重置后管理员会在下次启动 Go API 时按 `ADMIN_PASSWORD` 重新创建。PostgREST 无需重启，但结构变更后要执行：

```sql
notify pgrst, 'reload schema';
```

### 12.7 切回云端库

去掉 `PG_REST_BASE_URL`，并把 `CLOUDBASE_API_KEY` 换回 `.pg-key.local`，即恢复第 3 节的启动方式。已有的本地 token 与云端不通用，切换后重新登录。

### 12.8 本地模式注意事项

- 数据只存在本机，与云端库不互通；需要样本数据时可从云端导出后再导入。
- PostgREST 必须保持运行，否则后端所有账号接口返回 502/503。
- `service_role` 没有 `BYPASSRLS` 时，查询会被 RLS 静默过滤为空数组，表现为“登录正常但没有任何页面权限”。
- 表结构变更后一定要 `notify pgrst, 'reload schema';`，否则新表/新函数会 404。
- 小程序真机调试连的是 Go API，Go 连哪个库由 `PG_REST_BASE_URL` 决定，与小程序配置无关。

## 13. 启动清单

- [ ] `.pg-key.local` 存在且网关 curl 有数据
- [ ] Go API 启动并 `GET /api/health` 返回 ok
- [ ] `GET /api/admin/pages`（带 admin token）能返回 5 个权限点
- [ ] Web `http://127.0.0.1:5173` 可登录
- [ ] 注册→审批→授权链路可走通
- [ ] 测试数据已清理
- [ ] （本地模式）PostgREST 运行中，`local-pg-key.local` 可查询 `page`
- [ ] （本地模式）Go 启动日志出现「使用自定义 PG 网关」
