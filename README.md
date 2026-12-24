# Eliosys — Sistema de Ventas, Inventario y Punto de Venta (POS)

Plataforma web cliente-servidor para la gestión comercial de **punto de venta (POS)**, **inventario**, **clientes**, **emisión de comprobantes con correlativo automático** y **respaldos auditados de base de datos**.

Desarrollado como proyecto de modernización desde una solución de escritorio tradicional hacia una arquitectura web desacoplada, priorizando la integridad transaccional, la seguridad aplicativa y la facilidad de operación por rol.

---

## Stack Tecnológico

- **Frontend:** React 19 + Vite (SPA con sesión en memoria y protección XSS en impresión)
- **Backend:** Python 3 + FastAPI + SQLAlchemy (ORM) + Pydantic + PyMySQL + `bcrypt`
- **Base de Datos:** MySQL 8.x/9.x (local o en la nube, ej. Aiven Cloud con SSL verificado)
- **Automatización Operativa:** Scripts `.bat` de inicio/detención (Windows) y respaldos `.sql` con `mysqldump`

---

## Funcionalidades Principales

- **Autenticación y control por roles (RBAC):** Inicio de sesión con contraseñas encriptadas (`bcrypt`) y sesiones **JWT HS256**.
- **Panel Principal (Dashboard):** Resumen de productos activos, ventas registradas y monto acumulado en tiempo real, más descarga de respaldos `.sql` para administradores.
- **Punto de Venta (POS):** Carrito dinámico con validación y descuento automático de stock en servidor, emisión de **Boletas (`B001`)** y **Facturas (`F001`)** con correlativo único.
- **Inventario y Catálogo:** CRUD de productos con búsqueda rápida y borrado lógico (`estado`).
- **Directorio de Clientes:** Gestión de clientes (`DNI`/`RUC`/pasaporte, dirección, teléfono y correo) con validación de unicidad de documento.
- **Historial y Comprobantes:** Consulta detallada de ventas e impresión segura de tickets/comprobantes.
- **Respaldos Auditados:** Generación y descarga de copias `.sql` mediante `mysqldump`, con registro de auditoría en `historial_backups`.

---

## Modelo de Datos

El esquema relacional está normalizado (3NF) en 7 tablas InnoDB (`utf8mb4`): `categorias`, `productos`, `personas`, `usuarios`, `ventas`, `detalle_ventas` e `historial_backups`.

![Diagrama Entidad-Relación de Eliosys](image.png)

---

## Estructura del Proyecto

```text
sis_ventas/
├── backend/                # API REST en FastAPI (modelos, rutas, seguridad y backups)
├── frontend-react/         # Interfaz web en React 19 + Vite
├── base_datos_eliosys.sql  # Script SQL con el esquema de 7 tablas y datos de ejemplo
├── .env.example            # Plantilla de variables de entorno (sin secretos reales)
├── image.png               # Diagrama Entidad-Relación (MySQL Workbench)
├── iniciar_sistema.bat     # Instala/verifica entornos e inicia backend y frontend (Windows)
├── detener_sistema.bat     # Detiene los procesos del sistema (Windows)
├── DOCUMENTACION.md        # Arquitectura, seguridad y flujo transaccional
└── INFORME_SISTEMA.md      # Requerimientos, modelo de datos y conclusiones técnicas
```

---

## Instalación y Configuración

### 1. Clonar el repositorio

```bash
git clone https://github.com/Exickdot/sis_ventas.git
cd sis_ventas
```

### 2. Configurar variables de entorno

Copia `.env.example` a `.env` en la raíz del proyecto y completa tus valores:

```bash
copy .env.example .env
```

Principales variables definidas en `.env.example`:

- `DATABASE_URL`: cadena de conexión SQLAlchemy + PyMySQL hacia tu base de datos MySQL.
- `JWT_SECRET_KEY`: clave secreta aleatoria de al menos 32 caracteres para firmar tokens JWT HS256 (generable con `python -c "import secrets; print(secrets.token_hex(32))"`).
- `DB_SSL`: usar `true` si el servidor MySQL requiere TLS/SSL (ej. Aiven Cloud). Se complementa con `DB_SSL_VERIFY=true` (por defecto) y `DB_SSL_CA` opcional.
- `CORS_ORIGINS`: lista explícita de orígenes permitidos separados por coma (ej. `http://localhost:5173,http://127.0.0.1:5173`).
- Opcionales: `JWT_EXPIRE_MINUTES` (por defecto `480`) y `MYSQLDUMP_PATH` (si `mysqldump` no está en el `PATH`).

> Nunca subas tu archivo `.env` ni credenciales reales al repositorio.

### 3. Preparar la base de datos (opcional con script SQL)

Si deseas precargar el esquema y los datos de demostración de productos/clientes, ejecuta `base_datos_eliosys.sql` en tu servidor MySQL. Los usuarios de ejemplo incluidos en el script están **desactivados por seguridad** (`estado = 0`), sin contraseñas predeterminadas.

*(Al iniciar el backend, SQLAlchemy también garantiza la creación automática de tablas faltantes.)*

### 4. Instalar dependencias

- **Backend (Python):**
  ```bash
  python -m venv venv
  venv\Scripts\activate
  pip install -r backend/requirements.txt
  ```

- **Frontend (Node.js):**
  ```bash
  cd frontend-react
  npm install
  cd ..
  ```

### 5. Crear usuario administrador inicial

```bash
python backend/create_users.py
```

El script solicita la contraseña de forma segura por consola (o acepta `ADMIN_LOGIN`, `ADMIN_PASSWORD`, `ADMIN_NAME` y opcionalmente `CAJERO_LOGIN`/`CAJERO_PASSWORD` como variables de entorno).

### 6. Ejecutar el sistema

- **Opción rápida (Windows):** ejecuta `iniciar_sistema.bat` para levantar backend (`http://127.0.0.1:8000`) y frontend (`http://localhost:5173`). Para cerrar ambos procesos, ejecuta `detener_sistema.bat`.
- **Opción manual:**
  ```bash
  # Terminal 1 - Backend
  cd backend
  ..\venv\Scripts\python.exe -m uvicorn main:app --reload

  # Terminal 2 - Frontend
  cd frontend-react
  npm run dev
  ```

---

## Guía Rápida de Uso por Rol

| Rol | Acceso en la interfaz | Flujo de trabajo principal |
| :--- | :--- | :--- |
| **Administrador** | Panel Principal, Ingreso a Caja (POS), Ver Registros Ventas, Catálogo de Inventario y Fichero Clientes | 1. Revisar métricas del día/inventario en **Panel Principal**.<br>2. Gestionar productos (alta, edición, borrado lógico) en **Catálogo de Inventario** y clientes en **Fichero Clientes**.<br>3. Registrar ventas en **Ingreso a Caja (POS)** y consultar/reimprimir en **Ver Registros Ventas**.<br>4. Descargar respaldos `.sql` desde **Panel Principal**. |
| **Cajero / Vendedor** | Acceso directo a **Ingreso a Caja (POS)** y **Ver Registros Ventas** | 1. Seleccionar cliente y tipo de comprobante (`Boleta` o `Factura`).<br>2. Agregar productos y cantidades al carrito y confirmar el cobro.<br>3. Consultar e imprimir comprobantes desde **Ver Registros Ventas**. |
| **Almacenero** *(API)* | Endpoints de inventario (`/api/productos`) y lectura de clientes (`/api/clientes`) | Gestión de alta, actualización y borrado lógico de productos sin permisos sobre facturación ni respaldos. |

---

## Seguridad y Calidad (QA)

- **JWT HS256 y sesión en memoria:** Tokens firmados con HMAC-SHA256, verificación en tiempo constante y expiración configurable. El token se almacena exclusivamente en memoria del estado React (no en `localStorage`) y la sesión se cierra automáticamente ante `HTTP 401`.
- **RBAC estricto en backend:** Cada endpoint valida el rol del usuario autenticado (`Administrador`, `Cajero`/`Vendedor`, `Almacenero`).
- **Hashing `bcrypt` y mitigación de timing:** Contraseñas encriptadas con sal aleatoria (límite de 72 bytes) y verificación contra hash ficticio cuando el usuario no existe.
- **Rate limiting en `/api/login`:** Bloqueo temporal tras 10 intentos fallidos por IP en 300 segundos (`HTTP 429`).
- **Integridad de precios, usuario y stock en servidor:** `POST /api/ventas` ignora precios e `id_usuario` del cliente, bloquea productos y última venta de la serie con `with_for_update()` en transacciones atómicas, consolida líneas duplicadas y calcula totales con `Decimal`.
- **Prevención XSS en comprobantes:** `escapeHtml` aplicado a todos los datos dinámicos al imprimir y `printWindow.opener = null`.
- **SSL verificado en MySQL:** `DB_SSL_VERIFY=true` por defecto (`CERT_REQUIRED` y `check_hostname=True`).
- **Backups seguros y auditados:** `mysqldump` recibe la contraseña mediante `MYSQL_PWD` (no en argumentos CLI), aplica `--ssl-mode=REQUIRED` cuando `DB_SSL=true`, limpia archivos parciales ante errores y audita en `historial_backups`.
- **Cabeceras HTTP y CORS explícito:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` y orígenes CORS explícitos sin comodín `*`.
- **Pruebas y verificación:** Controles de seguridad validados mediante pruebas automatizadas en FastAPI (autenticación, RBAC, rate limiting, manipulación de precios/usuario, stock, cabeceras, CORS y SSL), además de verificación estática (`npm run lint`) y compilación (`npm run build`) en `frontend-react/`.

---

## Documentación Adicional

- [DOCUMENTACION.md](DOCUMENTACION.md): arquitectura detallada, matriz de seguridad, estructura del código y flujo transaccional.
- [INFORME_SISTEMA.md](INFORME_SISTEMA.md): requerimientos funcionales/no funcionales, diagramas Mermaid (ER y secuencia) y conclusiones técnicas.
