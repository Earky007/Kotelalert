@echo off
cd /d "%~dp0.."
where git >nul 2>nul || (echo CHYBA: Nainstalujte Git z git-scm.com & pause & exit /b 1)
if exist .git (echo Slozka uz je propojena s Gitem. & pause & exit /b 0)
git init
git remote add origin https://github.com/Earky007/Kotelalert.git
git fetch origin || (echo CHYBA: Nelze se spojit s GitHubem. & rmdir /s /q .git & pause & exit /b 1)
rem Prevezme historii z GitHubu a ponecha vase mistni soubory
git reset origin/main
git branch -M main
git branch --set-upstream-to=origin/main main
for /f "delims=" %%f in ('git ls-files --deleted') do git checkout -- "%%f"
git status --short
echo Hotovo. Zmeny odeslete pres git_push.bat
pause
