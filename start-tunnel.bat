@echo off
chcp 65001 >nul
echo ========================================
echo   启动本地服务器 + Cloudflare 外网隧道
echo ========================================
echo.

REM 检查 cloudflared 是否存在
if not exist "cloudflared.exe" (
    echo 正在下载 cloudflared...
    powershell -Command "Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile 'cloudflared.exe' -UseBasicParsing"
    if errorlevel 1 (
        echo 下载失败，请检查网络连接
        pause
        exit /b 1
    )
)

REM 启动本地服务器（后台）
echo [1/2] 启动本地服务器...
start /min "" cmd /c "node server.js"

REM 等待服务器启动
timeout /t 3 /nobreak >nul

REM 启动 Cloudflare 隧道
echo [2/2] 启动 Cloudflare 外网隧道...
echo.
echo ========================================
echo   外网地址将在下方显示，请稍等...
echo ========================================
echo.

cloudflared.exe tunnel --url http://localhost:3000
