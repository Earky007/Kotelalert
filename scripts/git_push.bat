@echo off
setlocal
cd /d "%~dp0.."
where git >nul 2>nul || (echo CHYBA: Git neni nainstalovan. & pause & exit /b 1)
git add .
set /p MSG=Zprava commitu [Update Kotelalert]: 
if "%MSG%"=="" set MSG=Update Kotelalert
git diff --cached --quiet
if errorlevel 1 git commit -m "%MSG%"
git push -u origin main
if errorlevel 1 (echo Push se nezdaril. Zkuste nejprve scripts\git_pull.bat. & pause & exit /b 1)
echo Push dokoncen. Vercel po propojeni GitHubu spusti novy deployment.
pause