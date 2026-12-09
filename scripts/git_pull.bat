@echo off
setlocal
cd /d "%~dp0.."
git pull --rebase origin main
if errorlevel 1 echo Pull selhal nebo vznikl konflikt. Opravte konflikty a spustte git rebase --continue.
pause