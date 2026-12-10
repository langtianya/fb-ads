@echo off
setlocal

cd /d "%~dp0"

echo [1/4] Checking pnpm...
where pnpm >nul 2>nul
if errorlevel 1 (
  echo pnpm was not found. Install Node.js, then run: corepack enable
  pause
  exit /b 1
)

echo [2/4] Bumping patch version...
node scripts\bump-version.cjs
if errorlevel 1 goto failed

echo [3/4] Installing dependencies...
call pnpm install --frozen-lockfile
if errorlevel 1 goto failed

echo [4/4] Building Windows installer...
call pnpm run dist:win
if errorlevel 1 goto failed

echo Refreshing Windows icon cache hint...
ie4uinit.exe -show >nul 2>nul

echo.
echo Done. Output folder:
echo %cd%\release
pause
exit /b 0

:failed
echo.
echo Build failed.
pause
exit /b 1
