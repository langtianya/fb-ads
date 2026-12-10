@echo off
setlocal

cd /d "%~dp0"

echo [1/6] Checking pnpm...
where pnpm >nul 2>nul
if errorlevel 1 (
  echo pnpm was not found. Install Node.js, then run: corepack enable
  pause
  exit /b 1
)

set "STORE_ENV_FILE=.env.store.local"
if exist "%STORE_ENV_FILE%" (
  echo Loading Microsoft Store variables from %STORE_ENV_FILE%...
  for /f "usebackq eol=# tokens=1,* delims==" %%A in ("%STORE_ENV_FILE%") do (
    if not defined %%A set "%%A=%%B"
  )
)

echo [2/6] Checking Microsoft Store MSIX identity...
if not defined MSIX_IDENTITY_NAME (
  if not defined MICROSOFT_STORE_IDENTITY_NAME (
    echo Missing MSIX_IDENTITY_NAME.
    echo Copy identityName from Partner Center MSIX package identity.
    echo Example: set "MSIX_IDENTITY_NAME=YourPublisher.YourApp"
    pause
    exit /b 1
  )
)
if not defined MSIX_PUBLISHER (
  if not defined MICROSOFT_STORE_PUBLISHER (
    echo Missing MSIX_PUBLISHER.
    echo Copy publisher from Partner Center MSIX package identity.
    echo Example: set "MSIX_PUBLISHER=CN=..., O=..., C=..."
    pause
    exit /b 1
  )
)

echo [3/6] Installing dependencies...
call pnpm install --frozen-lockfile
if errorlevel 1 goto failed

echo [4/6] Building app...
call pnpm run build
if errorlevel 1 goto failed

echo [5/6] Building Microsoft Store AppX package...
if exist release-store rmdir /s /q release-store
call pnpm exec electron-builder --win appx --x64 --config electron-builder.store.cjs
if errorlevel 1 goto failed

echo [6/6] Building Microsoft Store MSIX package...
call :buildMsixFromAppx
if errorlevel 1 goto failed

echo.
echo Done. Microsoft Store package output folder:
echo %cd%\release-store
echo.
echo Upload the .msix file from this folder to Partner Center.
echo The .appx file is also kept in the same folder.
pause
exit /b 0

:failed
echo.
if defined MSIX_TEMP if exist "%MSIX_TEMP%" rmdir /s /q "%MSIX_TEMP%"
echo Microsoft Store package build failed.
pause
exit /b 1

:buildMsixFromAppx
set "MAKEAPPX_PATH="
if defined MAKEAPPX_EXE (
  if exist "%MAKEAPPX_EXE%" set "MAKEAPPX_PATH=%MAKEAPPX_EXE%"
)

if not defined MAKEAPPX_PATH (
  for /f "delims=" %%P in ('where makeappx.exe 2^>nul') do (
    if not defined MAKEAPPX_PATH set "MAKEAPPX_PATH=%%P"
  )
)

if not defined MAKEAPPX_PATH (
  if exist "C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64\makeappx.exe" set "MAKEAPPX_PATH=C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64\makeappx.exe"
)

if not defined MAKEAPPX_PATH (
  if exist "C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x64\makeappx.exe" set "MAKEAPPX_PATH=C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x64\makeappx.exe"
)

if not defined MAKEAPPX_PATH (
  if exist "C:\Program Files\Windows Kits\10\bin\10.0.26100.0\x64\makeappx.exe" set "MAKEAPPX_PATH=C:\Program Files\Windows Kits\10\bin\10.0.26100.0\x64\makeappx.exe"
)

if not defined MAKEAPPX_PATH (
  if exist "C:\Program Files\Windows Kits\10\bin\10.0.22621.0\x64\makeappx.exe" set "MAKEAPPX_PATH=C:\Program Files\Windows Kits\10\bin\10.0.22621.0\x64\makeappx.exe"
)

if not defined MAKEAPPX_PATH (
  echo MakeAppx.exe was not found.
  echo Install the Windows SDK, or set MAKEAPPX_EXE to the full path of MakeAppx.exe.
  exit /b 1
)

set "STORE_APPX="
for /f "delims=" %%F in ('dir /b /a:-d /o:-d "release-store\*.appx" 2^>nul') do (
  if not defined STORE_APPX set "STORE_APPX=release-store\%%F"
)

if not defined STORE_APPX (
  echo No .appx package was found in release-store.
  exit /b 1
)

for %%F in ("%STORE_APPX%") do set "STORE_MSIX=%%~dpnF.msix"
set "MSIX_TEMP=release-store\msix-unpack-%RANDOM%%RANDOM%"

if exist "%MSIX_TEMP%" rmdir /s /q "%MSIX_TEMP%"
mkdir "%MSIX_TEMP%"
if errorlevel 1 exit /b 1

echo Using MakeAppx: %MAKEAPPX_PATH%
echo Source AppX: %STORE_APPX%
echo Output MSIX: %STORE_MSIX%

"%MAKEAPPX_PATH%" unpack /p "%STORE_APPX%" /d "%MSIX_TEMP%"
if errorlevel 1 exit /b 1

if exist "%STORE_MSIX%" del /f /q "%STORE_MSIX%"
"%MAKEAPPX_PATH%" pack /d "%MSIX_TEMP%" /p "%STORE_MSIX%" /o
if errorlevel 1 exit /b 1

rmdir /s /q "%MSIX_TEMP%"
set "MSIX_TEMP="
exit /b 0
