@echo off
rem Publish the demo to Cloudflare Workers (free plan): static site + the small Worker in src\worker.
rem Double-click, or run: D:\projects\linore\scripts\deploy.cmd
rem The first time your browser opens Cloudflare: click "Allow". Everything else runs by itself.
cd /d D:\projects\linore
set npm_config_cache=D:\.npm-cache
call node --no-warnings scripts\build.ts --catalogue=real
if errorlevel 1 exit /b 1
call npx.cmd --yes wrangler@4 whoami | findstr /C:"You are logged in" >nul || call npx.cmd --yes wrangler@4 login
call npx.cmd --yes wrangler@4 deploy --var REAL_CATALOGUE:1
if errorlevel 1 exit /b 1
echo.
echo Done. The demo is at https://linore-demo.abdullahrathore-va.workers.dev
pause
