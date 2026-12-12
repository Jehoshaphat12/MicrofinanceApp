@echo off
cd C:\pocketbase\
echo Starting PocketBase server...
echo Access URLs:
echo   Local: http://localhost:8090
echo   Admin: http://localhost:8090/_/
echo   Network: http://172.23.144.163:8090
echo.
pocketbase.exe serve --http=0.0.0.0:8090
pause