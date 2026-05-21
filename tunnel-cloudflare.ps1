# ============================================================================
# Cloudflare Tunnel 内网穿透启动脚本（免费，无需注册第三方账号）
# 让外网任意设备访问你的本地服务器
# ============================================================================

param(
    [int]$Port = 3000
)

function Write-Info($msg)  { Write-Host $msg -ForegroundColor Cyan }
function Write-OK($msg)    { Write-Host $msg -ForegroundColor Green }
function Write-Warn($msg)  { Write-Host $msg -ForegroundColor Yellow }
function Write-Err($msg)   { Write-Host $msg -ForegroundColor Red }

Write-Info "========================================"
Write-Info "  Cloudflare Tunnel 内网穿透工具"
Write-Info "========================================`n"

# 检查 cloudflared 是否已安装
$cfPath = Get-Command cloudflared -ErrorAction SilentlyContinue
if (-not $cfPath) {
    $commonPaths = @(
        "$env:LOCALAPPDATA\cloudflared\cloudflared.exe",
        "$env:ProgramFiles\Cloudflare\cloudflared.exe",
        "$env:USERPROFILE\cloudflared.exe",
        "$env:USERPROFILE\Downloads\cloudflared.exe"
    )
    foreach ($p in $commonPaths) {
        if (Test-Path $p) {
            $cfPath = $p
            break
        }
    }
}

if (-not $cfPath) {
    Write-Err "未找到 cloudflared。正在尝试自动下载...`n"

    $downloadUrl = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
    $outputPath = "$env:TEMP\cloudflared.exe"

    try {
        Write-Info "正在从 GitHub 下载 cloudflared..."
        Invoke-WebRequest -Uri $downloadUrl -OutFile $outputPath -UseBasicParsing
        $cfPath = $outputPath
        Write-OK "下载成功: $outputPath`n"
    } catch {
        Write-Err "自动下载失败。请手动下载："
        Write-Warn "https://github.com/cloudflare/cloudflared/releases"
        Write-Warn "下载后把 cloudflared.exe 放到当前目录或系统 PATH 中`n"
        Read-Host "按回车键退出"
        exit 1
    }
}

$cfExe = if ($cfPath -is [string]) { $cfPath } else { $cfPath.Source }
Write-OK "找到 cloudflared: $cfExe"

# 检查本地服务器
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

# 启动 Cloudflare Tunnel（不需要注册账号！）
Write-Info "`n正在启动 Cloudflare Tunnel..."
Write-Info "首次运行会显示一个外网 URL，直接复制给别人即可访问`n"
Write-Info "========================================"
Write-Info "  外网访问地址将在下方显示"
Write-Info "========================================`n"

& $cfExe tunnel --url "http://localhost:$Port"
