@echo off
setlocal
cd /d "%~dp0"
title Granthika Web Server

if not exist "frontend\dist\index.html" (
    echo Building web frontend...
    pushd frontend
    call npm run build
    popd
    if %ERRORLEVEL% NEQ 0 (
        echo Frontend build failed.
        pause
        exit /b 1
    )
)

set "SERVER=rust\target\release\granthika.exe"
if not exist "%SERVER%" set "SERVER=rust\target\debug\granthika.exe"

if exist "%SERVER%" (
    "%SERVER%"
    exit /b %ERRORLEVEL%
)

echo Granthika web server has not been built yet. Building and starting now...
cargo run --release --manifest-path rust\Cargo.toml -p granthika-server --bin granthika
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo Build or launch failed. See the messages above.
    pause
)
