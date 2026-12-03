@echo off
setlocal
cd /d "%~dp0"
title Granthika

set "APP=rust\target\release\granthika-app.exe"
if not exist "%APP%" set "APP=rust\target\debug\granthika-app.exe"

if exist "%APP%" (
    start "" "%APP%"
    exit /b 0
)

echo Granthika has not been built yet. Building the debug app now...
cargo run --manifest-path rust\Cargo.toml -p granthika-app
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo Build or launch failed. See the messages above.
    pause
)
