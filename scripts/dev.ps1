# 一键启动本地联调环境：Go API + React Web（可选打开微信开发者工具）
#
# 用法（在项目根目录）：
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev.ps1 -NoMp
#   $env:PG_REST_BASE_URL="http://127.0.0.1:3000"; powershell -File scripts\dev.ps1
#
# 或直接双击 scripts\dev.cmd。
# 已在运行的服务会被复用；日志写入 scripts\.logs。
# Ctrl+C 停止由本脚本启动的进程。

param(
    [switch]$NoMp,
    [string]$PgRestBaseUrl = $env:PG_REST_BASE_URL
)

$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$LogDir = Join-Path $PSScriptRoot ".logs"
$BinDir = Join-Path $PSScriptRoot ".bin"
$ApiHealth = "http://127.0.0.1:8080/api/health"
$WebUrl = "http://127.0.0.1:5173"

New-Item -ItemType Directory -Force -Path $LogDir, $BinDir | Out-Null

function Test-Url([string]$Url) {
    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        return ($response.StatusCode -ge 200 -and $response.StatusCode -lt 400)
    } catch {
        return $false
    }
}

function Wait-Url([string]$Url, [int]$Seconds, [string]$Name, [string]$LogPath) {
    for ($i = 0; $i -lt $Seconds; $i++) {
        if (Test-Url $Url) { return }
        Start-Sleep -Seconds 1
    }
    Write-Host "[ERROR] $Name 启动超时，日志：$LogPath" -ForegroundColor Red
    if (Test-Path $LogPath) {
        Write-Host "----- 日志末尾 -----" -ForegroundColor DarkGray
        Get-Content $LogPath -Tail 30 | ForEach-Object { Write-Host "  $_" }
        Write-Host "-------------------" -ForegroundColor DarkGray
    }
    throw "$Name 启动失败"
}

function Resolve-ApiKey([string]$LocalPgUrl) {
    if (-not [string]::IsNullOrWhiteSpace($env:CLOUDBASE_API_KEY)) {
        return $env:CLOUDBASE_API_KEY.Trim()
    }
    $localKey = Join-Path $Root "local-pg-key.local"
    $cloudKey = Join-Path $Root ".pg-key.local"
    if (-not [string]::IsNullOrWhiteSpace($LocalPgUrl) -and (Test-Path $localKey)) {
        return (Get-Content -Path $localKey -Raw).Trim()
    }
    if (Test-Path $cloudKey) {
        return (Get-Content -Path $cloudKey -Raw).Trim()
    }
    throw "缺少数据库 API Key：请确认 .pg-key.local 存在，或设置 CLOUDBASE_API_KEY"
}

$apiKey = Resolve-ApiKey $PgRestBaseUrl
$dbMode = "CloudBase PG"
if (-not [string]::IsNullOrWhiteSpace($PgRestBaseUrl)) {
    $dbMode = "本地 PostgreSQL（$PgRestBaseUrl）"
}

Write-Host "== LittleLionNap 本地联调 ==" -ForegroundColor Cyan
Write-Host "项目目录：$Root"
Write-Host "数据库：  $dbMode"
Write-Host ""

$apiProc = $null
$webProc = $null

try {
    if (Test-Url $ApiHealth) {
        Write-Host "[跳过] Go API 已在 8080 运行，直接复用" -ForegroundColor Yellow
    } else {
        $exe = Join-Path $BinDir "littlelion-api.exe"
        $serverDir = Join-Path $Root "server\littlelion-api"

        Write-Host "[1/3] 编译 Go API..."
        Push-Location $serverDir
        try {
            & go build -o $exe .
            if ($LASTEXITCODE -ne 0) { throw "Go 编译失败" }
        } finally {
            Pop-Location
        }

        Write-Host "[2/3] 启动 Go API..."
        $env:CLOUDBASE_API_KEY = $apiKey
        if ([string]::IsNullOrWhiteSpace($env:JWT_SECRET)) { $env:JWT_SECRET = "dev-secret-2026" }
        $env:GIN_MODE = "release"
        if ([string]::IsNullOrWhiteSpace($PgRestBaseUrl)) {
            Remove-Item Env:\PG_REST_BASE_URL -ErrorAction SilentlyContinue
        } else {
            $env:PG_REST_BASE_URL = $PgRestBaseUrl
        }

        $apiProc = Start-Process -FilePath $exe -WorkingDirectory $serverDir -PassThru -NoNewWindow `
            -RedirectStandardOutput (Join-Path $LogDir "api.out.log") `
            -RedirectStandardError (Join-Path $LogDir "api.err.log")

        Wait-Url $ApiHealth 60 "Go API" (Join-Path $LogDir "api.err.log")
    }

    if (Test-Url $WebUrl) {
        Write-Host "[跳过] Web 已在 5173 运行，直接复用" -ForegroundColor Yellow
    } else {
        Write-Host "[3/3] 启动 Web（Vite）..."
        $webProc = Start-Process -FilePath "npm.cmd" -ArgumentList @("run", "dev") -WorkingDirectory $Root -PassThru -NoNewWindow `
            -RedirectStandardOutput (Join-Path $LogDir "web.out.log") `
            -RedirectStandardError (Join-Path $LogDir "web.err.log")

        Wait-Url $WebUrl 90 "Web" (Join-Path $LogDir "web.err.log")
    }

    if (-not $NoMp) {
        $cliCandidates = @(
            "C:\Program Files (x86)\Tencent\微信web开发者工具\cli.bat",
            "C:\Program Files\Tencent\微信web开发者工具\cli.bat",
            (Join-Path $env:LOCALAPPDATA "Programs\微信web开发者工具\cli.bat")
        )
        $cli = $cliCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
        if ($cli) {
            Write-Host "[小程序] 打开微信开发者工具..."
            Start-Process -FilePath $cli -ArgumentList @("open", "--project", (Join-Path $Root "miniprogram")) | Out-Null
            Write-Host "        若未打开：开发者工具 → 设置 → 安全设置 → 开启服务端口"
        } else {
            Write-Host "[小程序] 未找到微信开发者工具，手动导入：$(Join-Path $Root 'miniprogram')" -ForegroundColor Yellow
        }
    }

    Write-Host ""
    Write-Host "Go API   $ApiHealth" -ForegroundColor Green
    Write-Host "Web      $WebUrl" -ForegroundColor Green
    Write-Host "日志     scripts\.logs\api.out.log、web.out.log"
    Write-Host "管理员   用户名 admin；首次创建时密码在 api.out.log（已有账号沿用原密码）"
    Write-Host ""

    if (-not $apiProc -and -not $webProc) {
        Write-Host "两个服务均已在运行，本脚本退出。" -ForegroundColor Yellow
        return
    }

    Write-Host "联调环境已就绪，按 Ctrl+C 停止。" -ForegroundColor Green
    while ($true) {
        Start-Sleep -Seconds 2
        if ($apiProc -and $apiProc.HasExited) { throw "Go API 已退出，请查看 scripts\.logs\api.err.log" }
        if ($webProc -and $webProc.HasExited) { throw "Web 已退出，请查看 scripts\.logs\web.err.log" }
    }
} finally {
    if ($webProc -and -not $webProc.HasExited) {
        Write-Host "停止 Web（PID $($webProc.Id)）..."
        & taskkill /F /T /PID $webProc.Id 2>$null | Out-Null
    }
    if ($apiProc -and -not $apiProc.HasExited) {
        Write-Host "停止 Go API（PID $($apiProc.Id)）..."
        & taskkill /F /T /PID $apiProc.Id 2>$null | Out-Null
    }
}
