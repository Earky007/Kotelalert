@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0.."
if not exist .git (echo Nejdriv spustte setup_repo.bat & pause & exit /b 1)
git status --short
set "MSG="
set /p "MSG=Popis zmeny [Update]: "
if not defined MSG set "MSG=Update"
git add -A
git diff --cached --quiet
if errorlevel 1 (
  git commit -m "!MSG!"
  if errorlevel 1 (echo Commit selhal. Nastavte git config --global user.name a user.email & pause & exit /b 1)
)
git pull --rebase origin main || (echo Konflikt nebo chyba pri stahovani. Nic nebylo odeslano. & pause & exit /b 1)
git push -u origin main || (echo Push selhal. Zkontrolujte prihlaseni k GitHubu. & pause & exit /b 1)
echo Odeslano.
pause
