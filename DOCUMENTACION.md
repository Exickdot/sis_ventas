# Documentación Técnica del Sistema de Ventas "Eliosys"

Esta documentación describe la arquitectura, el modelo de datos, los controles de seguridad implementados y el flujo transaccional del sistema **Eliosys**, sirviendo como guía técnica de referencia para operación, auditoría de calidad (QA) y mantenimiento continuo.

---

## 1. Objetivo del Sistema

**Eliosys** es una plataforma web de planificación de recursos empresariales (ERP) enfocada en el Punto de Venta (POS) y la gestión de inventarios. Su objetivo principal es automatizar el registro de ventas, centralizar la información de clientes y productos, emitir comprobantes con correlativo automático y mantener la consistencia estricta del stock en tiempo real.

---

## 2. Arquitectura del Sistema

El proyecto utiliza una arquitectura **Cliente-Servidor desacoplada**:

- **Frontend (Capa de Presentación):** Desarrollado en **React 19** con **Vite**. Es una Single Page Application (SPA) que gestiona la interfaz de usuario, las validaciones visuales, el consumo autenticado de la API mediante `authFetch` (con cierre automático de sesión ante respuestas `401`) y la generación segura de comprobantes imprimibles.
- **Backend (Capa de Negocio):** Desarrollado en **Python 3** con **FastAPI**. Expone una API RESTful que valida datos de entrada con **Pydantic**, aplica autenticación JWT, control de acceso basado en roles (RBAC), rate limiting y reglas transaccionales de inventario y ventas.
- **Base de Datos (Capa de Datos):** **MySQL** (local o en la nube, ej. Aiven Cloud), gestionada mediante **SQLAlchemy** (ORM) con **PyMySQL**. El uso de ORM parametriza las consultas y previene inyecciones SQL. La conexión remota admite **SSL con verificación estricta de certificados** habilitada por defecto (`DB_SSL=true` y `DB_SSL_VERIFY=true` con `CERT_REQUIRED` y `check_hostname=True`, más soporte opcional para certificado `DB_SSL_CA`).

---

## 3. Modelo de Datos (Estructura Relacional)

La base de datos está normalizada (3NF) en 7 tablas para garantizar la integridad referencial y evitar redundancias:

- **`categorias` y `productos`**: Relación 1 a muchos. Almacena códigos, precios de compra/venta, ubicación física, fecha de vencimiento, estado lógico y stock disponible.
- **`personas`**: Entidad generalizada para `Clientes` y `Proveedores`, con tipo/número de documento (`DNI`/`RUC`/`Pasaporte`) único y datos de contacto.
- **`usuarios`**: Gestiona las credenciales (`login` único, `password` con hash `bcrypt`), estado de cuenta y rol (`Administrador`, `Cajero`/`Vendedor`, `Almacenero`).
- **`ventas` y `detalle_ventas`**: Relación 1 a muchos. `ventas` almacena la cabecera (cliente, usuario autenticado, serie/correlativo, impuesto, total y estado) y `detalle_ventas` congela la cantidad y el precio de venta vigente al momento de la transacción.
- **`historial_backups`**: Registro de auditoría con fecha, nombre de archivo `.sql` e identificador del administrador que ejecutó el respaldo.

![Diagrama Entidad-Relación de Eliosys](image.png)

---

## 4. Estructura del Repositorio

El código está organizado en dos módulos principales:

### `/backend` (API y Lógica de Servidor)
- `main.py`: Aplicación FastAPI, configuración de CORS explícito, cabeceras HTTP de seguridad, rate limiting, dependencias de autenticación/RBAC y endpoints REST.
- `security.py`: Hashing/verificación de contraseñas con `bcrypt` (límite de 72 bytes y hash ficticio para mitigación de timing) y generación/validación de tokens **JWT HS256**.
- `database.py`: Configuración de conexión a MySQL mediante SQLAlchemy y construcción del contexto SSL con verificación de certificados (`build_ssl_connect_args`).
- `models.py`: Modelos ORM de SQLAlchemy para las 7 tablas relacionales.
- `schemas.py`: Esquemas Pydantic para validación estricta de entradas y serialización de respuestas.
- `backup.py`: Generación de respaldos `.sql` con `mysqldump` pasando credenciales por `MYSQL_PWD`, soporte SSL, limpieza de archivos parciales y registro de errores.
- `create_users.py`: Utilidad CLI para crear el usuario administrador inicial (y opcionalmente un cajero) sin contraseñas fijas en el código fuente.

### `/frontend-react` (Interfaz Web)
- `src/App.jsx`: Pantallas de Login, Panel Principal (Dashboard), Caja/POS, Registro de Ventas, Inventario de Productos y Directorio de Clientes, con `authToken` almacenado únicamente en memoria de React.
- `src/index.css`: Estilos visuales de la interfaz web.

---

## 5. Controles de Seguridad Implementados

| Control | Implementación en Eliosys |
| :--- | :--- |
| **Autenticación JWT HS256** | Tokens firmados con HMAC-SHA256 y librería estándar (`sub`, `rol`, `nombre`, `iat`, `exp`), verificados en tiempo constante (`hmac.compare_digest`). Exige `JWT_SECRET_KEY` de al menos 32 caracteres y expiración configurable (`JWT_EXPIRE_MINUTES`, 480 min por defecto). El token reside solo en memoria del estado React (nunca en `localStorage`). |
| **Autorización RBAC por Rol** | Dependencia `require_roles` en cada endpoint protegido: `Administrador` (acceso total incluyendo clientes y backups), `Cajero`/`Vendedor` (POS, consulta de catálogo, clientes y ventas) y `Almacenero` (CRUD con borrado lógico de productos y lectura de catálogo/clientes). |
| **Hashing de Contraseñas (`bcrypt`)** | Contraseñas encriptadas con `bcrypt` y sal aleatoria, rechazando entradas superiores a 72 bytes. En `/api/login` siempre se ejecuta una verificación de hash (usando un hash ficticio cuando el usuario no existe) para mitigar diferencias de tiempo y enumeración de usuarios. |
| **Rate Limiting en Login** | Límite en memoria de **10 intentos fallidos por IP en una ventana de 300 segundos**; al superarlo, `/api/login` responde con `HTTP 429`. Los intentos exitosos limpian el contador de esa combinación IP/usuario. |
| **Validación de Precios y Stock en Servidor** | `/api/ventas` ignora cualquier precio o `id_usuario` externo: obtiene el usuario del JWT, consolida productos duplicados, bloquea filas con `with_for_update()` en orden determinista, verifica stock y calcula el total exclusivamente con `precio_venta` de la base de datos. El correlativo de la serie (`B001`/`F001`) también se bloquea con `with_for_update()`. |
| **Protección XSS en Comprobantes** | La vista de impresión (`handlePrint`) escapa todos los campos dinámicos mediante `escapeHtml` y desvincula la ventana emergente con `printWindow.opener = null`. |
| **SSL con Verificación de Certificados** | Cuando `DB_SSL=true`, `database.py` activa `DB_SSL_VERIFY=true` por defecto (`ssl.CERT_REQUIRED` y `check_hostname=True`), permitiendo indicar un certificado CA personalizado (`DB_SSL_CA`). |
| **Backups Auditados (`mysqldump`)** | Endpoint `GET /api/backup` restringido a `Administrador`. Ejecuta `mysqldump` con `--single-transaction`, `--ssl-mode=REQUIRED` (si `DB_SSL=true`), pasa la contraseña por la variable de entorno `MYSQL_PWD` (no por CLI), elimina archivos parciales ante fallos y registra cada respaldo en `historial_backups`. |
| **Cabeceras HTTP y CORS** | Middleware añade `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y `Referrer-Policy: no-referrer`. CORS admite únicamente orígenes explícitos configurados en `CORS_ORIGINS` (excluyendo el comodín `*`). |

---

## 6. Proceso Clave: Flujo Transaccional de Venta (POS)

1. **Selección en Frontend:** El usuario autenticado elige el cliente, el tipo de comprobante (`Boleta` o `Factura`), los productos y sus cantidades. React muestra el subtotal estimado como referencia visual.
2. **Petición Autenticada:** Al cobrar, `authFetch` envía el token `Authorization: Bearer <token>` y un JSON mínimo: `{ id_cliente, tipo_comprobante, detalles: [{ id_producto, cantidad }] }`.
3. **Identificación y Validación RBAC:** FastAPI valida el JWT HS256, confirma que el usuario esté activo y que su rol sea `Administrador`, `Cajero` o `Vendedor`.
4. **Verificación y Bloqueo de Filas:** Se valida la existencia del cliente, se agrupan líneas duplicadas del mismo producto y se bloquean los registros en `productos` con `with_for_update()` ordenados por `id_producto` para evitar condiciones de carrera y deadlocks. Se comprueba que cada producto esté activo y cuente con stock suficiente.
5. **Cálculo en Servidor y Correlativo:** El total se calcula usando `Decimal` con el `precio_venta` real de la base de datos. Se bloquea la última venta de la serie (`B001` para Boleta, `F001` para Factura) con `with_for_update()` y se genera el siguiente número correlativo de 6 dígitos.
6. **Transacción Atómica:** Se inserta la cabecera en `ventas` (asignando `id_usuario` desde el JWT), se insertan los registros en `detalle_ventas` con el precio vigente y se descuenta el stock en `productos`. Ante cualquier error se ejecuta `db.rollback()`; si todo es correcto, se confirma con `db.commit()`.

---

## 7. Líneas de Evolución

- Incorporación del módulo de compras a proveedores para registrar ingresos automáticos de inventario.
- Adopción de React Router para navegación por URLs y gestión de rutas protegidas.
- Almacenamiento distribuido (ej. Redis) para rate limiting compartido en despliegues con múltiples réplicas de backend.
- Ampliación de reportes analíticos exportables (CSV/PDF) por rango de fechas y categoría.
