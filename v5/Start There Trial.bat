@echo off
where pythonw >nul 2>nul || (echo Python was not found on this PC. & pause & exit /b 1)
start "" pythonw "%~dp0there_trial.py"
