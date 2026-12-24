@echo off
title ELIOSYS - Deteniendo Sistema...
color 0C

echo.
echo  =========================================
echo    ELIOSYS - Deteniendo servidores...
echo  =========================================
echo.

REM --- Cerrar solo las ventanas lanzadas por iniciar_sistema.bat ---
echo  [1/2] Deteniendo Backend (ELIOSYS Backend)...
taskkill /F /T /FI "WINDOWTITLE eq ELIOSYS Backend*" >nul 2>&1
echo         Backend detenido.

echo  [2/2] Deteniendo Frontend (ELIOSYS Frontend)...
taskkill /F /T /FI "WINDOWTITLE eq ELIOSYS Frontend*" >nul 2>&1
echo         Frontend detenido.

echo.
echo  Sistema detenido correctamente.
echo  Puedes cerrar esta ventana.
echo.
pause
