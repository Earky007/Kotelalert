@echo off
setlocal
cd /d "%~dp0.."
where vercel >nul 2>nul || (echo Nainstalujte Node.js a Vercel CLI: npm i -g vercel & pause & exit /b 1)
vercel --prod
pause