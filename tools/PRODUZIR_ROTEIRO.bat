@echo off
cd /d "%~dp0"
echo Modo real: exige autorizacao expressa e conferencia financeira.
py -3 ponte_apo.py --real
pause
