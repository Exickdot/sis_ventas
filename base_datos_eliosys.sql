-- ==========================================
-- SCRIPT DE BASE DE DATOS: SISTEMA ELIOSYS
-- ==========================================
-- Proyecto: Sistema de Ventas e Inventario Eliosys
-- Autor: Alexis Cáceres
-- Motor de Base de Datos: MySQL Server (Compatible con versiones 8.0 y 9.x)
-- ==========================================

-- -----------------------------------------------------
-- 1. CREACIÓN DE LA BASE DE DATOS
-- -----------------------------------------------------
CREATE DATABASE IF NOT EXISTS eliosys;
USE eliosys;

-- Limpiar tablas si ya existen (para evitar conflictos de re-ejecución)
-- Se eliminan en orden inverso a las relaciones de clave foránea
DROP TABLE IF EXISTS historial_backups;
DROP TABLE IF EXISTS detalle_ventas;
DROP TABLE IF EXISTS ventas;
DROP TABLE IF EXISTS usuarios;
DROP TABLE IF EXISTS personas;
DROP TABLE IF EXISTS productos;
DROP TABLE IF EXISTS categorias;

-- -----------------------------------------------------
-- 2. CREACIÓN DE TABLAS (CON CLAVES PRIMARIAS Y FORÁNEAS)
-- -----------------------------------------------------

-- Tabla 1: Categorías
CREATE TABLE categorias (
    id_categoria INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL,
    descripcion VARCHAR(255),
    estado TINYINT(1) DEFAULT 1 -- 1 = Activo, 0 = Inactivo
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla 2: Productos (Artículos)
CREATE TABLE productos (
    id_producto INT AUTO_INCREMENT PRIMARY KEY,
    codigo VARCHAR(50) UNIQUE,
    nombre VARCHAR(100) NOT NULL,
    id_categoria INT,
    ubicacion VARCHAR(100),
    precio_compra DECIMAL(10,2),
    precio_venta DECIMAL(10,2) NOT NULL,
    stock INT NOT NULL,
    fecha_vencimiento DATE,
    estado TINYINT(1) DEFAULT 1,
    FOREIGN KEY (id_categoria) REFERENCES categorias(id_categoria) 
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla 3: Personas (Clientes y Proveedores)
CREATE TABLE personas (
    id_persona INT AUTO_INCREMENT PRIMARY KEY,
    tipo_persona VARCHAR(20) NOT NULL, -- 'Cliente' o 'Proveedor'
    nombre VARCHAR(100) NOT NULL,
    tipo_documento VARCHAR(20), -- 'DNI', 'RUC', 'Pasaporte'
    num_documento VARCHAR(20) UNIQUE,
    direccion VARCHAR(100),
    telefono VARCHAR(20),
    email VARCHAR(100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla 4: Usuarios (Accesos al Sistema)
CREATE TABLE usuarios (
    id_usuario INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    dni VARCHAR(15) UNIQUE,
    email VARCHAR(100),
    rol VARCHAR(20) NOT NULL, -- 'Administrador', 'Vendedor', 'Almacenero'
    login VARCHAR(30) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL, -- Soporta contraseñas encriptadas (Hasheadas)
    estado TINYINT(1) DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla 5: Ventas (Cabecera)
CREATE TABLE ventas (
    id_venta INT AUTO_INCREMENT PRIMARY KEY,
    id_cliente INT,
    id_usuario INT,
    tipo_comprobante VARCHAR(20) NOT NULL, -- 'Boleta', 'Factura', 'Ticket'
    serie_comprobante VARCHAR(10),
    num_comprobante VARCHAR(10) NOT NULL,
    fecha_hora DATETIME DEFAULT CURRENT_TIMESTAMP,
    impuesto DECIMAL(4,2) DEFAULT 0.18, -- IGV / Impuesto general (ej: 0.18 para 18%)
    total DECIMAL(10,2) NOT NULL,
    estado VARCHAR(20) DEFAULT 'Aceptado', -- 'Aceptado', 'Anulado'
    FOREIGN KEY (id_cliente) REFERENCES personas(id_persona)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla 6: Detalle de Ventas (Relación de Productos en cada Venta)
CREATE TABLE detalle_ventas (
    id_detalle_venta INT AUTO_INCREMENT PRIMARY KEY,
    id_venta INT,
    id_producto INT,
    cantidad INT NOT NULL,
    precio_venta DECIMAL(10,2) NOT NULL,
    descuento DECIMAL(10,2) DEFAULT 0.00,
    FOREIGN KEY (id_venta) REFERENCES ventas(id_venta) 
        ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY (id_producto) REFERENCES productos(id_producto)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla 7: Historial de Backups (Auditoría de Seguridad)
CREATE TABLE historial_backups (
    id_backup INT AUTO_INCREMENT PRIMARY KEY,
    fecha DATETIME DEFAULT CURRENT_TIMESTAMP,
    nombre_archivo VARCHAR(255) NOT NULL,
    id_usuario INT,
    FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------
-- 3. INSERCIÓN DE REGISTROS DE PRUEBA (DUMMY DATA)
-- -----------------------------------------------------

-- Insertar Categorías
INSERT INTO categorias (nombre, descripcion, estado) VALUES
('Tecnología', 'Dispositivos electrónicos, laptops, tablets y accesorios', 1),
('Oficina y Escritorio', 'Materiales de escritorio, papel, archivadores y sillas ergonómicas', 1),
('Servicios', 'Servicios de consultoría, instalación y soporte técnico', 1),
('Almacenamiento', 'Discos duros, memorias USB, y almacenamiento en la nube', 1);

-- Insertar Productos (Relacionados con Categorías)
INSERT INTO productos (codigo, nombre, id_categoria, ubicacion, precio_compra, precio_venta, stock, fecha_vencimiento, estado) VALUES
('PROD-001', 'Laptop Asus Zenbook 14', 1, 'Pasillo A - Estante 2', 850.00, 1200.00, 15, '2029-12-31', 1),
('PROD-002', 'Mouse Inalámbrico Logitech MX Master 3', 1, 'Pasillo A - Estante 3', 60.00, 99.90, 45, NULL, 1),
('PROD-003', 'Silla de Oficina Ergonómica Premium', 2, 'Almacén Central - Zona B', 120.00, 199.00, 20, NULL, 1),
('PROD-004', 'Memoria USB Sandisk 64GB 3.0', 4, 'Pasillo A - Vitrina 1', 8.00, 15.50, 100, NULL, 1),
('PROD-005', 'Disco Duro Sólido Kingston 1TB SSD', 4, 'Pasillo A - Estante 4', 45.00, 75.00, 30, NULL, 1);

-- Insertar Personas (Clientes y Proveedores)
INSERT INTO personas (tipo_persona, nombre, tipo_documento, num_documento, direccion, telefono, email) VALUES
('Proveedor', 'Distribuidora Tecnológica S.A.C.', 'RUC', '20601234567', 'Av. Las Empresas 456, Lima', '01-4455667', 'ventas@distritech.com'),
('Proveedor', 'Mobiliarios y Oficinas del Sur', 'RUC', '20509876543', 'Av. Industrial 789, Arequipa', '054-282828', 'contacto@mobisur.com'),
('Cliente', 'Juan Carlos Mendoza Prado', 'DNI', '45897612', 'Calle Los Alces 123, Miraflores', '999888777', 'juan.mendoza@gmail.com'),
('Cliente', 'María Fernanda Ruíz Castro', 'DNI', '72345678', 'Av. Larco 452, Dpto 302, Lima', '987654321', 'maria.ruiz@outlook.com'),
('Cliente', 'Consorcio de Ingenieros S.A.', 'RUC', '20456123987', 'Av. Primavera 1010, Surco', '01-7198899', 'proyectos@consorcioing.com');

-- Insertar Usuarios de ejemplo (DESACTIVADOS por seguridad, sin contrasenas predeterminadas)
-- Para crear un usuario administrador activo ejecuta: python backend/create_users.py
INSERT INTO usuarios (nombre, dni, email, rol, login, password, estado) VALUES
('Alexis Cáceres', '48765432', 'alexis.admin@eliosys.com', 'Administrador', 'Alexis', '!DISABLED_USE_CREATE_USERS_PY!', 0),
('Juan Pérez', '45123689', 'juan.vendedor@eliosys.com', 'Vendedor', 'Juan', '!DISABLED_USE_CREATE_USERS_PY!', 0),
('Sofía Almacén', '71234567', 'sofia.almacen@eliosys.com', 'Almacenero', 'Sofia', '!DISABLED_USE_CREATE_USERS_PY!', 0);

-- Insertar Ventas (Cabecera)
-- Venta 1: Boleta emitida a Juan Carlos Mendoza por el vendedor Juan Pérez
INSERT INTO ventas (id_cliente, id_usuario, tipo_comprobante, serie_comprobante, num_comprobante, impuesto, total, estado) VALUES
(3, 2, 'Boleta', 'B001', '00000001', 0.18, 1299.90, 'Aceptado');

-- Venta 2: Factura emitida a Consorcio de Ingenieros S.A. por el administrador Alexis
INSERT INTO ventas (id_cliente, id_usuario, tipo_comprobante, serie_comprobante, num_comprobante, impuesto, total, estado) VALUES
(5, 1, 'Factura', 'F001', '00000001', 0.18, 2525.00, 'Aceptado');

-- Insertar Detalle de Ventas (Asociados a las Ventas de arriba)
-- Detalles de la Venta 1 (Total: 1200 + 99.90 = 1299.90)
INSERT INTO detalle_ventas (id_venta, id_producto, cantidad, precio_venta, descuento) VALUES
(1, 1, 1, 1200.00, 0.00), -- 1 Laptop Asus Zenbook 14
(1, 2, 1, 99.90, 0.00);    -- 1 Mouse Logitech MX Master 3

-- Detalles de la Venta 2 (nTotal: (1200*2) + (75*1) = 2475 + 50 (otros) = 2525.00)
INSERT INTO detalle_ventas (id_venta, id_producto, cantidad, precio_venta, descuento) VALUES
(2, 1, 2, 1200.00, 0.00), -- 2 Laptops Asus Zenbook 14
(2, 5, 1, 75.00, 0.00);    -- 1 SSD Kingston 1TB

-- Insertar Historial de Backups
INSERT INTO historial_backups (nombre_archivo, id_usuario) VALUES
('backup_eliosys_2026_06_30_230000.sql', 1),
('backup_eliosys_2026_07_01_000000.sql', 1);

-- -----------------------------------------------------
-- 4. CONSULTAS DE VERIFICACIÓN (OPCIONALES)
-- -----------------------------------------------------
-- Para comprobar que todo esté cargado correctamente
-- SELECT * FROM categorias;
-- SELECT * FROM productos;
-- SELECT * FROM personas;
-- SELECT * FROM usuarios;
-- SELECT * FROM ventas;
-- SELECT * FROM detalle_ventas;
-- SELECT * FROM historial_backups;
