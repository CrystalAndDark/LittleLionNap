# 小程序真机联调指南（路线 A：本地后端 + 真机调试）

适用场景：在真机上跑小程序、后端跑在自己电脑上，不依赖线上部署与域名白名单。

关键前提：微信只在「开发者工具内」和「手机开启调试模式」时跳过服务器域名校验。因此本路线必须用**真机调试**（不是预览/体验版），且手机与电脑在同一局域网。

## 0. 前置条件

| 项 | 要求 |
|---|---|
| 小程序 AppID | `wxe8394f6f336c3c45`，当前微信号具备开发权限 |
| 后端 | Go API 监听 `0.0.0.0:8080` |
| 数据库 | CloudBase PG（`oral-bobcat-d3g0je43i4e350ca8`），本机已有 `.pg-key.local` |
| 网络 | 手机与电脑同一 Wi-Fi，或电脑开热点给手机连 |
| 工具 | 微信开发者工具，导入目录 `d:/code/LittleLionNap/miniprogram` |

## 1. 启动本地后端

在项目根目录执行（窗口保持打开）：

```bash
cd d:/code/LittleLionNap
CLOUDBASE_API_KEY="$(cat .pg-key.local)" \
JWT_SECRET="dev-secret-2026" \
ADMIN_PASSWORD="Admin@123456" \
go -C server/littlelion-api run .
```

- 首次启动会自动创建管理员 `admin`，密码取 `ADMIN_PASSWORD`。
- 启动日志出现 `Listening and serving HTTP on :8080` 即就绪。
- 本机验证：`curl http://127.0.0.1:8080/api/health` 返回 `{"status":"ok"}`。

## 2. 获取电脑局域网 IP

```powershell
Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.IPAddress -like "192.168.*" -or $_.IPAddress -like "10.*" } |
  Select-Object IPAddress, InterfaceAlias
```

记下形如 `192.168.1.23` 的地址。手机端不能使用 `localhost` 或 `127.0.0.1`（那指向手机自己）。

如果电脑和手机不在同一网段，用电脑开热点让手机连接，再重新查一次 IP。

## 3. 放行 Windows 防火墙 8080 端口

以管理员身份打开 PowerShell，执行一次：

```powershell
netsh advfirewall firewall add rule name="LittleLion 8080" dir=in action=allow protocol=TCP localport=8080
```

未放行时表现为手机请求一直超时、浏览器打不开。

## 4. 验证手机可达后端

在**手机浏览器**打开：

```
http://192.168.1.23:8080/api/health
```

返回 `{"status":"ok",...}` 再继续。若打不开，依次排查：IP 是否写错、是否同一 Wi-Fi、防火墙、路由器 AP 隔离。

## 5. 修改小程序接口地址

编辑 `miniprogram/config.js`：

```js
const API_BASE_URL = "http://192.168.1.23:8080";

module.exports = {
  API_BASE_URL,
};
```

提交代码前务必改回线上 https 地址，避免把局域网 IP 带进仓库。

### 5.1 不改代码临时切换地址

在微信开发者工具控制台执行（仅影响当前工具的缓存，不改源码）：

```js
wx.setStorageSync("littlelion_api_base", "http://192.168.1.23:8080");
// 恢复 config.js 中的地址
wx.removeStorageSync("littlelion_api_base");
```

请求时会实时读取该值，改完重新编译即可。请求失败时 Console 会打印 `[api] 路径 请求失败：<errMsg>，当前地址：<实际地址>`，可据此判断是域名校验、地址错误还是后端未启动。

## 6. 开发者工具设置并启动真机调试

1. 用微信开发者工具导入 `miniprogram/`，确认 AppID 正确。
2. 右上角「详情」→「本地设置」→ 勾选 **不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书**。
3. 工具栏点击 **真机调试**（不是「预览」），用手机微信扫码。
4. 手机保持与电脑同一网络，扫码后自动进入调试模式；此时 http 与局域网 IP 均可请求。
5. 需要看日志时，在真机调试窗口查看 Console 与 Network。

> 换成「预览」或「体验版」时，域名校验会重新生效，本路线的局域网地址将无法使用。

## 7. 联调流程（建议按顺序）

1. 小程序进入登录页（未登录会自动跳转）。
2. 点击「申请开通」，用测试账号提交注册（密码至少 8 位）。
3. 提交成功后自动登录并进入「审核中」。
4. 电脑浏览器打开 `http://127.0.0.1:5173`（前端需先 `npm run dev`），用 `admin` 登录。
5. 「账号审核」→ 通过并勾选页面权限（默认基础版：工作台、小程序首页、我的）。
6. 回到小程序点「刷新状态」，进入首页，确认菜单/功能入口与授权一致。
7. 在「我的」测试绑定微信（需要后端配置 `WECHAT_APPID` / `WECHAT_SECRET`，否则返回 503 属预期）。
8. 退出后点「微信一键登录」，验证免密进入。

## 8. 常见问题

| 现象 | 原因与处理 |
|---|---|
| `request:fail url not in domain list` | 用了预览/体验版，或手机未开调试模式；必须走「真机调试」 |
| `网络异常，请检查接口地址、域名校验或后端是否已启动` | 请求未到后端：看 Console 的 `[api]` 日志确认 `errMsg` 与实际地址，按第 5.1 节切换地址或开启调试 |
| 手机请求超时 | 用了 `127.0.0.1`、不在同一 Wi-Fi、防火墙未放行、路由器 AP 隔离 |
| 手机返回 404 | `config.js` 还指向旧线上地址，或后端没启动 |
| 登录提示用户名或密码错误 | 账号尚未注册，或密码不足 8 位被前端拦截 |
| `/me` 返回 401 | 切换过后端/JWT 密钥，本地 token 失效；清缓存后重新登录 |
| 绑定微信 503 | 后端未配置 `WECHAT_APPID` / `WECHAT_SECRET` |
| 管理员密码忘记 | 用 `ADMIN_PASSWORD` 重新启动只会创建缺失的管理员，不会重置已有密码；需要直接改库或删除 `admin` 后重启 |

## 9. 联调结束后的收尾

1. `miniprogram/config.js` 改回线上地址：
   `https://littlelion-api-361682-14-1258166792.sh.run.tcloudbase.com`
2. 开发者工具「清缓存」→「清除数据缓存」，避免继续使用本地后端签发的 token。
3. 停止本地 Go API（`Ctrl+C`）。
4. 「详情」中的「不校验合法域名」只影响本机开发，可按需保留勾选。

## 10. 验收清单

- [ ] 手机浏览器能打开 `/api/health`
- [ ] 真机调试可注册并进入审核中
- [ ] 管理员审批后小程序刷新即进入首页
- [ ] 未授权页面的入口不显示
- [ ] 退出后可重新登录
- [ ] 绑定微信成功后可用微信一键登录（配置了微信密钥时）

## 11. 安全提醒

- `.pg-key.local` 是服务端 API Key，已被 `*.local` 忽略；不要提交、不要贴到聊天或截图里。
- 本地 `JWT_SECRET` 与 `ADMIN_PASSWORD` 仅用于开发，线上必须换成独立值。
- 局域网 IP 属于本机环境信息，不要写死进提交的代码。
