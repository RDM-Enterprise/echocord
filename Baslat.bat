@echo off
set "PATH=C:\Program Files\nodejs;%PATH%"
cd /d "%~dp0"
if not exist "out\main\index.js" (
    echo EchoCord ilk kez derleniyor...
    call "C:\Program Files\nodejs\npm.cmd" run build
)
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0out\main\index.js"
