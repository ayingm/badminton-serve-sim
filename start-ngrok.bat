@echo off
chcp 65001 >nul
echo ========================================
echo   启动本地服务器 + ngrok 外网隧道
echo ========================================
echo.

REM 检查 ngrok.exe
if not exist "ngrok.exe" (
    echo [错误] 未找到 ngrok.exe
    echo.
    echo 请按以下步骤操作：
    echo   1. 访问 https://ngrok.com/download
    echo   2. 下载 Windows (64-bit) 版本
    echo   3. 把 ngrok.exe 放到当前文件夹
    echo   4. 首次使用先运行: setup-ngrok.ps1
    echo.
    pause
    exit /b 1
)

REM 检查是否已配置 authtoken
ngrok.exe config check >nul 2>&1
if errorlevel 1 (
    echo [错误] ngrok 尚未配置 authtoken
    echo 请先运行: setup-ngrok.ps1
    echo.
    pause
    exit /b 1
)

REM 启动本地服务器
echo [1/2] 启动本地服务器...
start /min "" cmd /c "node server.js"
timeout /t 3 /nobreak >nul

REM 启动 ngrok 隧道
echo [2/2] 启动 ngrok 外网隧道...
echo.
echo ========================================
echo   外网地址将在下方显示
echo   请等待几秒钟...
echo ========================================
echo.

ngrok.exe http 3000
