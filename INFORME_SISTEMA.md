# Informe Técnico del Sistema de Ventas "Eliosys"

Este documento contiene la especificación de diseño, requerimientos, arquitectura de software, modelo de datos, controles de seguridad y conclusiones técnicas del sistema **Eliosys**, desarrollado bajo un enfoque cliente-servidor desacoplado.

---

## 1. Introducción

El sistema **Eliosys** es una plataforma web para la planificación de recursos empresariales (ERP) enfocada en la gestión de puntos de venta (POS) e inventarios. Surge como un proyecto de modernización tecnológica que reemplaza una solución de escritorio tradicional (Visual Studio y SQL Server) por una aplicación web contemporánea, distribuida y mantenible.

La arquitectura está completamente desacoplada en dos capas principales: un cliente web dinámico desarrollado en **React 19** con **Vite** y una API REST de lógica de negocio desarrollada en **FastAPI** (Python 3), respaldada por una base de datos relacional **MySQL** (local o en la nube, ej. Aiven Cloud). El sistema cubre el ciclo comercial principal: gestión de catálogo y clientes, registro seguro de ventas con correlativo automático, impresión de comprobantes y respaldos auditados de base de datos.

---

## 2. Justificación

La modernización desde un entorno de escritorio hacia una arquitectura web moderna responde a criterios clave de ingeniería de software y eficiencia operativa:

1. **Portabilidad y Accesibilidad:** Al ejecutarse en navegador web, **Eliosys** elimina instalaciones locales pesadas por estación de trabajo y permite operar desde cualquier equipo compatible con acceso a la red autorizada.
2. **Eficiencia en Costos:** Sustituir motores licenciados por **MySQL** reduce costos de infraestructura y facilita el despliegue en la nube con opciones escalables.
3. **Mantenibilidad y Escalabilidad Desacoplada:** La separación entre Frontend (React) y Backend (FastAPI) permite evolucionar la interfaz y las reglas de negocio de forma independiente mediante un contrato API validado con Pydantic.
4. **Seguridad por Diseño:** El uso de ORM (**SQLAlchemy**), autenticación **JWT HS256**, control de acceso basado en roles (**RBAC**), hashing con **bcrypt**, verificación estricta de certificados **SSL** y validaciones transaccionales del lado servidor reducen de forma sustancial los riesgos de manipulación de datos, inyección SQL, XSS y accesos no autorizados.

---

## 3. Requerimientos del Sistema

### 3.1. Requerimientos Funcionales (RF)

| Código | Requerimiento | Descripción |
| :--- | :--- | :--- |
| **RF-01** | **Autenticación JWT y RBAC** | Inicio de sesión mediante `/api/login` con contraseñas protegidas por `bcrypt` y emisión de tokens **JWT HS256** con expiración configurable. Los permisos se aplican en el backend por rol: `Administrador` (gestión completa), `Cajero`/`Vendedor` (POS y consulta de catálogo, clientes y ventas) y `Almacenero` (gestión de productos y consulta de catálogo/clientes). |
| **RF-02** | **Gestión de Catálogo (Categorías e Inventario)** | Registro, actualización, listado y borrado lógico de productos (`estado`), incluyendo código único, nombre, categoría, ubicación física, precios de compra/venta, stock y fecha de vencimiento. |
| **RF-03** | **Gestión de Clientes (Personas)** | Administración centralizada de terceros distinguidos por `tipo_persona` (`Cliente` o `Proveedor`), con validación de unicidad en documento (`DNI`/`RUC`/pasaporte) y datos de contacto. |
| **RF-04** | **Proceso de Ventas (POS)** | Emisión de comprobantes (`Boleta` serie `B001` / `Factura` serie `F001`) con cálculo de totales y correlativo automático del lado servidor. El cliente solo envía identificadores y cantidades; los precios y el usuario responsable provienen del servidor y del JWT. |
| **RF-05** | **Validación Transaccional de Stock** | Verificación en tiempo real con bloqueo de filas (`with_for_update`) antes de confirmar la venta, consolidando productos repetidos e impidiendo existencias negativas. |
| **RF-06** | **Impresión Segura de Comprobantes** | Generación de vista imprimible del ticket/comprobante con escapado HTML (`escapeHtml`) sobre todos los datos dinámicos para evitar inyección XSS y aislamiento de ventana (`opener = null`). |
| **RF-07** | **Copias de Seguridad Auditadas** | Generación y descarga bajo demanda de respaldos `.sql` vía `mysqldump` (solo `Administrador`), pasando credenciales mediante `MYSQL_PWD` y registrando cada ejecución en `historial_backups`. |

### 3.2. Requerimientos No Funcionales (RNF)

- **RNF-01: Rendimiento y Latencia:** El backend en FastAPI procesa solicitudes CRUD y transaccionales de venta con baja latencia bajo condiciones normales de red.
- **RNF-02: Disponibilidad y Respaldo:** La base de datos MySQL en la nube (Aiven) junto con la herramienta integrada de respaldos `.sql` garantizan continuidad operativa y recuperación ante incidentes.
- **RNF-03: Seguridad Criptográfica y de Transporte:** Contraseñas encriptadas con `bcrypt` (límite de 72 bytes y mitigación de timing en login), sesiones firmadas con **JWT HS256** almacenadas solo en memoria del cliente y conexiones MySQL protegidas con **SSL verificando certificados** (`CERT_REQUIRED` y `check_hostname=True` por defecto vía `DB_SSL_VERIFY=true`).
- **RNF-04: Protección contra Abuso y Endurecimiento Web:** Rate limiting en `/api/login` (10 intentos fallidos por IP cada 300 segundos, devolviendo `HTTP 429`), políticas CORS con orígenes explícitos y cabeceras HTTP de seguridad (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`).
- **RNF-05: Consistencia Transaccional (ACID):** El registro de ventas, la asignación de correlativo y el descuento de stock se ejecutan en una única transacción con `with_for_update()`, `commit()` y `rollback()` automático ante cualquier excepción.
- **RNF-06: Verificación Automatizada de Calidad (QA):** Los controles críticos de seguridad se validan de forma automatizada (autenticación JWT, RBAC, rate limiting, manipulación de precios/usuario en ventas, stock insuficiente, SSL verificado, cabeceras de seguridad y CORS), junto con validación estática (`eslint`) y compilación (`vite build`) en el frontend.

---

## 4. Base de Datos

La base de datos de **Eliosys** está modelada bajo la tercera forma normal (3NF) con 7 tablas InnoDB en codificación `utf8mb4` para garantizar integridad referencial y soporte completo de caracteres.

![Diagrama Entidad-Relación de Eliosys](image.png)

### Modelo Entidad-Relación y Tablas

```mermaid
erDiagram
    categorias ||--o{ productos : "clasifica"
    personas ||--o{ ventas : "compra"
    usuarios ||--o{ ventas : "registra"
    usuarios ||--o{ historial_backups : "realiza"
    ventas ||--|{ detalle_ventas : "contiene"
    productos ||--o{ detalle_ventas : "se vende en"

    categorias {
        int id_categoria PK
        string nombre
        string descripcion
        boolean estado
    }
    productos {
        int id_producto PK
        string codigo UK
        string nombre
        int id_categoria FK
        string ubicacion
        decimal precio_compra
        decimal precio_venta
        int stock
        date fecha_vencimiento
        boolean estado
    }
    personas {
        int id_persona PK
        string tipo_persona
        string nombre
        string tipo_documento
        string num_documento UK
        string direccion
        string telefono
        string email
    }
    usuarios {
        int id_usuario PK
        string nombre
        string dni UK
        string email
        string rol
        string login UK
        string password
        boolean estado
    }
    ventas {
        int id_venta PK
        int id_cliente FK
        int id_usuario FK
        string tipo_comprobante
        string serie_comprobante
        string num_comprobante
        datetime fecha_hora
        decimal impuesto
        decimal total
        string estado
    }
    detalle_ventas {
        int id_detalle_venta PK
        int id_venta FK
        int id_producto FK
        int cantidad
        decimal precio_venta
        decimal descuento
    }
    historial_backups {
        int id_backup PK
        datetime fecha
        string nombre_archivo
        int id_usuario FK
    }
```

### Descripción de Entidades

1. **`categorias`**: Agrupa lógicamente los productos para facilitar la organización y consultas de stock.
2. **`productos`**: Almacena los bienes disponibles para comercialización, con control de existencias (`stock`), precios y borrado lógico (`estado`).
3. **`personas`**: Entidad generalizada que unifica a Clientes y Proveedores mediante el discriminador `tipo_persona`.
4. **`usuarios`**: Almacena credenciales encriptadas (`bcrypt`), estado de cuenta y roles operativos para RBAC.
5. **`ventas`**: Cabecera de cada transacción comercial, vinculando al cliente y al usuario autenticado que la emitió.
6. **`detalle_ventas`**: Detalle de artículos vendidos por transacción, congelando el precio vigente para preservar el histórico financiero.
7. **`historial_backups`**: Bitácora de auditoría de respaldos `.sql` generados desde la API.

---

## 5. Arquitectura y Flujo Transaccional

La comunicación entre cliente y servidor se realiza mediante peticiones HTTP asíncronas sobre **REST**, autenticadas con tokens **Bearer JWT HS256**.

### Flujo de Datos Transaccional (Proceso POS)

```mermaid
sequenceDiagram
    autonumber
    actor Cajero as Cajero / Administrador
    participant Front as Frontend (React SPA)
    participant Back as Backend (FastAPI API)
    participant DB as Base de Datos (MySQL)

    Cajero->>Front: Selecciona cliente, comprobante y productos
    Front->>Front: Calcula subtotal referencial en pantalla
    Cajero->>Front: Confirma venta
    Front->>Back: POST /api/ventas (Bearer JWT + id_cliente, tipo_comprobante, detalles)
    Note over Back: Valida firma JWT HS256, expiración y rol RBAC
    Back->>DB: Verifica existencia de cliente
    Back->>DB: Bloquea productos ordenados (SELECT ... FOR UPDATE)
    DB-->>Back: Retorna stock y precio_venta reales
    alt Producto inactivo o stock insuficiente
        Back->>DB: db.rollback()
        Back-->>Front: HTTP 400 / 404 con detalle
        Front-->>Cajero: Muestra alerta al usuario
    else Stock suficiente
        Back->>Back: Calcula total con Decimal usando precio de BD
        Back->>DB: Bloquea última venta de serie B001/F001 (FOR UPDATE)
        Back->>DB: Inserta ventas (id_usuario del JWT) y detalle_ventas
        Back->>DB: Descuenta stock en productos
        alt Error inesperado de BD
            DB-->>Back: Excepción
            Back->>DB: db.rollback()
            Back-->>Front: HTTP 500 error interno genérico
        else Transacción exitosa
            Back->>DB: db.commit()
            DB-->>Back: Confirmación ACID
            Back-->>Front: JSON (id_venta, num_comprobante, total)
            Front-->>Cajero: Actualiza registros y habilita impresión segura (escapeHtml)
        end
    end
```

---

## 6. Conclusiones Técnicas

1. **Modernización Arquitectónica Exitosa:** La transición desde un sistema de escritorio tradicional hacia React 19, FastAPI y MySQL mejora la portabilidad, mantenibilidad y capacidad de despliegue en entornos web y en la nube.
2. **Integridad de Negocio y Concurrencia:** El cálculo de totales del lado servidor con `Decimal`, la extracción de `id_usuario` desde el JWT y el bloqueo de filas (`with_for_update`) protegen tanto el inventario como la secuencia de comprobantes frente a manipulación del cliente y peticiones concurrentes.
3. **Postura de Seguridad Integral y Verificable:** La combinación de JWT HS256, RBAC, `bcrypt`, rate limiting, SSL con verificación de certificados, `mysqldump` auditado sin exponer contraseñas en CLI, escapado XSS en comprobantes y pruebas automatizadas de seguridad proporciona una base robusta y auditable.
4. **Experiencia Operativa Ágil:** La SPA en React ofrece acceso directo al punto de venta para cajeros y un panel de control con métricas en tiempo real y respaldo en un clic para administradores, respaldado por compilación y linting sin errores.
