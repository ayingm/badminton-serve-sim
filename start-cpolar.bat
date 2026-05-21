@echo off
chcp 65001 >nul
echo ========================================
echo   启动本地服务器 + cpolar 外网隧道
echo   （国内节点，国内访问无障碍）
echo ========================================
echo.

REM 检查 cpolar
where cpolar >nul 2>nul
if errorlevel 1 (
    echo [错误] 未找到 cpolar
    echo.
    echo 请按以下步骤操作：
    echo   1. 访问 https://www.cpolar.com 注册账号
    echo   2. 下载 Windows 客户端并安装
    echo   3. 安装后刷新环境变量，或重启终端
    echo.
    pause
    exit /b 1
)

REM 启动本地服务器
echo [1/2] 启动本地服务器...
start /min "" cmd /c "node server.js"
timeout /t 3 /nobreak >nul

REM 启动 cpolar
echo [2/2] 启动 cpolar 外网隧道...
echo.
echo ========================================
echo   外网地址将在下方显示
echo ========================================
echo.

cpolar http 3000
