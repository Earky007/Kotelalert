@echo off
cd /d "%~dp0..\agent"
if not exist config.json (copy config.example.json config.json & echo Vyplnte config.json a spustte znovu. & notepad config.json & exit /b)
python home_agent.py %*
pause
