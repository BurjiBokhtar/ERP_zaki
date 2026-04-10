@echo off
echo ================================================
echo    Бурҷи Бохтар ERP — Запуск
echo ================================================
echo.
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo ОШИБКА: Node.js не установлен!
    echo Скачай с https://nodejs.org
    pause & exit /b 1
)

if not exist node_modules (
    echo Первый запуск — устанавливаем зависимости...
    call npm install
)

echo.
echo Открой браузер: http://localhost:3000
echo Для остановки: Ctrl+C
echo.
call npm run dev
pause
