# ============================================================================
# ngrok 一键配置脚本
# 使用前请把 ngrok.exe 放到当前文件夹
# ============================================================================

function Write-Info($msg)  { Write-Host $msg -ForegroundColor Cyan }
function Write-OK($msg)    { Write-Host $msg -ForegroundColor Green }
function Write-Warn($msg)  { Write-Host $msg -ForegroundColor Yellow }
function Write-Err($msg)   { Write-Host $msg -ForegroundColor Red }

Write-Info "========================================"
Write-Info "  ngrok 配置向导"
Write-Info "========================================`n"

# 检查 ngrok.exe 是否存在
if (-not (Test-Path ".\ngrok.exe")) {
    Write-Err "未找到 ngrok.exe"
    Write-Warn "请去 https://ngrok.com/download 下载 Windows (64-bit) 版本"
    Write-Warn "把下载的 ngrok.exe 放到当前文件夹，然后重新运行此脚本`n"
    Read-Host "按回车退出"
    exit 1
}

Write-OK "找到 ngrok.exe"
& .\ngrok.exe --version
Write-Host ""

# 检查是否已配置 authtoken
$authCheck = & .\ngrok.exe config check 2>&1
if ($LASTEXITCODE -eq 0 -and $authCheck -notmatch "error|missing") {
    Write-OK "authtoken 已配置，可以直接使用"
    Write-Info "运行方式: .\start-ngrok.bat`n"
    Read-Host "按回车退出"
    exit 0
}

# 需要配置 authtoken
Write-Warn "ngrok 尚未配置 authtoken"
Write-Info "请按以下步骤操作："
Write-Host ""
Write-Host "  1. 访问 https://dashboard.ngrok.com/get-started/your-authtoken"
Write-Host "     （如果没有账号，先免费注册）"
Write-Host "  2. 复制你的 Authtoken（一串类似 2Xxxxxx... 的字符）"
Write-Host ""

$token = Read-Host "粘贴你的 ngrok authtoken"

if (-not $token) {
    Write-Err "未输入 authtoken，无法继续"
    exit 1
}

# 配置 authtoken
& .\ngrok.exe config add-authtoken $token

if ($LASTEXITCODE -eq 0) {
    Write-OK "`n配置成功！"
    Write-Info "以后启动外网隧道，直接运行: .\start-ngrok.bat`n"
} else {
    Write-Err "`n配置失败，请检查 authtoken 是否正确"
}

Read-Host "按回车退出"
