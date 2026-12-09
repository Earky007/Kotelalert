@echo off
cd /d "%~dp0.."
git pull --rebase --autostash origin main || echo Pull selhal nebo vznikl konflikt.
git status --short
pause
