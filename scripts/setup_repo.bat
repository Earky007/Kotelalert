@echo off
setlocal
cd /d "%~dp0.."
where git >nul 2>nul || (echo CHYBA: Git neni nainstalovan. & pause & exit /b 1)
if not exist .git git init
git branch -M main
git remote get-url origin >nul 2>nul
if errorlevel 1 git remote add origin https://github.com/Earky007/Kotelalert.git
git remote set-url origin https://github.com/Earky007/Kotelalert.git
git add .
git diff --cached --quiet
if errorlevel 1 git commit -m "Initial Kotelalert web app"
git fetch origin
git ls-remote --exit-code --heads origin main >nul 2>nul
if errorlevel 1 (
  git push -u origin main
) else (
  git pull --rebase origin main
  if errorlevel 1 (echo Pull selhal. Vyreste konflikty podle pokynu Gitu. & pause & exit /b 1)
  git push -u origin main
)
if errorlevel 1 (echo Synchronizace se nezdarila. Zkontrolujte opravneni k GitHubu. & pause & exit /b 1)
echo Hotovo. Vercel muze repozitar automaticky nasadit po propojeni.
pause