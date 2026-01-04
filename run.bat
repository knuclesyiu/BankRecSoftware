@echo off
REM Check if node.exe exists in the current directory
if exist "node.exe" (
    echo Found local node.exe, starting server...
    node.exe server.js
) else (
    REM Check if node is in the system PATH
    where node >nul 2>nul
    if %errorlevel% equ 0 (
        echo Found node in PATH, starting server...
        node server.js
    ) else (
        echo Error: Node.js is not found.
        echo Please download the Windows Binary (.zip) from https://nodejs.org/
        echo and place 'node.exe' in this folder.
        pause
    )
)
pause