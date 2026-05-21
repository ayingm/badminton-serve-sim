# ============================================================================
# ngrok 内网穿透启动脚本
# 让外网任意设备访问你的本地服务器
# ============================================================================

param(
    [int]$Port = 3000,
    [string]$Region = "ap"   # ap=亚太, us=美国, eu=欧洲, au=澳洲, sa=南美
)

# 颜色输出函数
function Write-Info($msg)  { Write-Host $msg -ForegroundColor Cyan }
function Write-OK($msg)    { Write-Host $msg -ForegroundColor Green }
function Write-Warn($msg)  { Write-Host $msg -ForegroundColor Yellow }
function Write-Err($msg)   { Write-Host $msg -ForegroundColor Red }

Write-Info "========================================"
Write-Info "  ngrok 内网穿透启动工具"
Write-Info "========================================`n"

# 1. 检查 ngrok 是否已安装
$ngrokPath = Get-Command ngrok -ErrorAction SilentlyContinue
if (-not $ngrokPath) {
    # 检查常见安装路径
    $commonPaths = @(
        "$env:LOCALAPPDATA\ngrok\ngrok.exe",
        "$env:USERPROFILE\ngrok\ngrok.exe",
        "$env:USERPROFILE\Downloads\ngrok\ngrok.exe",
        "$env:USERPROFILE\Desktop\ngrok.exe",
        "C:\ngrok\ngrok.exe"
    )
    foreach ($p in $commonPaths) {
        if (Test-Path $p) {
            $ngrokPath = $p
            break
        }
    }
}

if (-not $ngrokPath) {
    Write-Err "未找到 ngrok。请按以下步骤操作：`n"
    Write-Warn "1. 访问 https://ngrok.com 注册账号"
    Write-Warn "2. 下载 Windows 版 ngrok.exe"
    Write-Warn "3. 在 ngrok 网站的 Dashboard 复制你的 Authtoken"
    Write-Warn "4. 把 ngrok.exe 放到本目录，或添加到系统 PATH"
    Write-Warn "5. 首次运行需要执行: ngrok config add-authtoken <你的Token>`n"
    Write-Info "或者直接把 ngrok.exe 放到当前文件夹，然后重新运行此脚本。`n"
    Read-Host "按回车键退出"
    exit 1
}

$ngrokExe = if ($ngrokPath -is [string]) { $ngrokPath } else { $ngrokPath.Source }
Write-OK "找到 ngrok: $ngrokExe"

# 2. 检查 authtoken 是否配置
$authCheck = & $ngrokExe config check 2>&1
if ($LASTEXITCODE -ne 0 -or $authCheck -match "error|missing") {
    Write-Warn "ngrok 尚未配置 authtoken。"
    Write-Info "请去 https://dashboard.ngrok.com/get-started/your-authtoken 获取 Token"
    $token = Read-Host "输入你的 ngrok authtoken"
    if ($token) {
        & $ngrokExe config add-authtoken $token
        Write-OK "Authtoken 已配置"
    } else {
        Write-Err "未提供 authtoken，无法继续"
        exit 1
    }
}

# 3. 检查本地服务器是否在运行
$tcpConnections = Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue | Where-Object { $_.State -eq "Listen" }
if (-not $tcpConnections) {
    Write-Warn "端口 $Port 没有检测到本地服务器在运行。"
    Write-Info "先启动服务器: node server.js"
    $startServer = Read-Host "是否自动启动本地服务器? (y/n)"
    if ($startServer -eq "y" -or $startServer -eq "Y") {
        Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd `"$PWD`"; node server.js $Port" -WindowStyle Normal
        Write-Info "等待服务器启动..."
        Start-Sleep -Seconds 3
    } else {
        Write-Err "请先启动本地服务器后再运行此脚本"
        exit 1
    }
}

# 4. 启动 ngrok
Write-Info "`n正在启动 ngrok 隧道..."
Write-Info "地区: $Region | 转发到本地端口: $Port`n"
Write-Info "========================================"
Write-Info "  外网访问地址将在下方显示"
Write-Info "  （Forwarding 后面的 https://xxx.ngrok.io）"
Write-Info "========================================`n"

# ngrok 会阻塞运行，直接启动
& $ngrokExe http --region=$Region $Port
