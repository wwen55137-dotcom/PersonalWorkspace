@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe python -m venv .venv
.venv\Scripts\python.exe -c "import fastapi,uvicorn,openpyxl,xlrd,defusedxml" 2>nul || python -m pip --python .venv install -r requirements.txt
echo http://127.0.0.1:8765
.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8765 --no-proxy-headers
if errorlevel 1 pause
