@echo off
setlocal
cd /d "%~dp0"
echo === Downloading third-party libraries into vendor\ ===

if not exist vendor\blockly\msg mkdir vendor\blockly\msg

echo [1/2] Blockly 10 ...
call npm install blockly@10 --prefix vendor\tmp --no-audit --no-fund
if errorlevel 1 goto err
copy /Y vendor\tmp\node_modules\blockly\blockly_compressed.js vendor\blockly\ >nul
copy /Y vendor\tmp\node_modules\blockly\blocks_compressed.js vendor\blockly\ >nul
copy /Y vendor\tmp\node_modules\blockly\python_compressed.js vendor\blockly\ >nul
copy /Y vendor\tmp\node_modules\blockly\msg\en.js vendor\blockly\msg\ >nul
if exist vendor\tmp\node_modules\blockly\LICENSE copy /Y vendor\tmp\node_modules\blockly\LICENSE vendor\blockly\LICENSE.txt >nul
rmdir /S /Q vendor\tmp

echo [2/2] mpy-cross compiler ...
if exist vendor\mpy-tmp rmdir /S /Q vendor\mpy-tmp
git clone --depth 1 https://github.com/code4fukui/mpy-cross-v6 vendor\mpy-tmp
if errorlevel 1 goto err
if not exist vendor\mpy-cross mkdir vendor\mpy-cross
xcopy /E /I /Y vendor\mpy-tmp\build vendor\mpy-cross >nul
if exist vendor\mpy-tmp\LICENSE copy /Y vendor\mpy-tmp\LICENSE vendor\mpy-cross\LICENSE.txt >nul
rmdir /S /Q vendor\mpy-tmp

echo.
echo Done. Check that these exist:
dir /B vendor\blockly vendor\mpy-cross
exit /b 0

:err
echo.
echo FAILED. Make sure Node.js (npm) and Git are installed and you are online.
exit /b 1
