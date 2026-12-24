@echo off
title ELIOSYS - Iniciando Sistema (Modo Inteligente)...
color 0B

echo.
echo  =========================================
echo    ELIOSYS - Sistema de Ventas
echo    Instalador y Lanzador Automatico
echo  =========================================
echo.

REM Mover al directorio donde esta el .bat sin importar donde se guarde
cd /d "%~dp0"

echo [1/4] Verificando entorno de Python (Backend)...
if not exist "venv\Scripts\python.exe" (
    echo    No se encontro el entorno virtual. Creando uno nuevo...
    python -m venv venv
    echo    Instalando dependencias del Backend...
    call venv\Scripts\activate.bat
    pip install -r backend\requirements.txt
    call venv\Scripts\deactivate.bat
) else (
    echo    Entorno Python detectado.
)

echo.
echo [2/4] Verificando dependencias de React (Frontend)...
if not exist "frontend-react\node_modules\" (
    echo    No se encontraron los modulos de Node. Instalando...
    cd frontend-react
    call npm install
    cd ..
) else (
    echo    Modulos de React detectados.
)

echo.
echo [3/4] Levantando Backend (FastAPI)...
start "ELIOSYS Backend" cmd /k "cd /d "%~dp0backend" && "..\venv\Scripts\python.exe" -m uvicorn main:app --reload"

REM Esperar 3 segundos para que el backend arranque primero
timeout /t 3 /nobreak >nul

echo.
echo [4/4] Levantando Frontend (React)...
start "ELIOSYS Frontend" cmd /k "cd /d "%~dp0frontend-react" && npm run dev"

REM Esperar 4 segundos para que Vite compile
timeout /t 4 /nobreak >nul

echo.
echo  =========================================
echo    Sistema iniciado correctamente.
echo    Abriendo el navegador...
echo  =========================================
start "" "http://localhost:5173"

echo.
pause
