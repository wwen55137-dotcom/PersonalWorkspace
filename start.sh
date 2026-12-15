#!/bin/sh
set -eu
cd "$(dirname "$0")"
[ -x .venv/bin/python ] || python3 -m venv .venv
.venv/bin/python -c 'import fastapi,uvicorn,openpyxl,xlrd,defusedxml' 2>/dev/null || .venv/bin/python -m pip install -r requirements.txt
exec .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8765 --no-proxy-headers
