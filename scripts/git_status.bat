@echo off
cd /d "%~dp0.."
git status
git log --oneline -5
pause
