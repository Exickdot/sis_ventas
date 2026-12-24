from sqlalchemy import Column, Integer, String, Float, ForeignKey, DateTime, Boolean, Date, Numeric
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from database import Base

def get_utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)

class Categoria(Base):
    __tablename__ = "categorias"

    id_categoria = Column(Integer, primary_key=True, autoincrement=True)
    nombre = Column(String(50), nullable=False)
    descripcion = Column(String(255), nullable=True)
    estado = Column(Boolean, default=True)

class Producto(Base):
    __tablename__ = "productos"

    id_producto = Column(Integer, primary_key=True, autoincrement=True)
    codigo = Column(String(50), unique=True, nullable=True)
    nombre = Column(String(100), nullable=False)
    id_categoria = Column(Integer, ForeignKey("categorias.id_categoria"), nullable=True)
    ubicacion = Column(String(100), nullable=True)
    precio_compra = Column(Numeric(10, 2), nullable=True)
    precio_venta = Column(Numeric(10, 2), nullable=False)
    stock = Column(Integer, nullable=False)
    fecha_vencimiento = Column(Date, nullable=True)
    estado = Column(Boolean, default=True)

    categoria = relationship("Categoria")

class Persona(Base):
    __tablename__ = "personas"

    id_persona = Column(Integer, primary_key=True, autoincrement=True)
    tipo_persona = Column(String(20), nullable=True) # 'Cliente' o 'Proveedor'
    nombre = Column(String(100), nullable=False)
    tipo_documento = Column(String(20), nullable=True)
    num_documento = Column(String(20), unique=True, nullable=True)
    direccion = Column(String(100), nullable=True)
    telefono = Column(String(20), nullable=True)
    email = Column(String(100), nullable=True)

class Usuario(Base):
    __tablename__ = "usuarios"

    id_usuario = Column(Integer, primary_key=True, autoincrement=True)
    nombre = Column(String(100), nullable=False)
    dni = Column(String(15), unique=True, nullable=True)
    email = Column(String(100), nullable=True)
    rol = Column(String(20), nullable=False)
    login = Column(String(30), unique=True, nullable=False)
    password = Column(String(255), nullable=False)
    estado = Column(Boolean, default=True)

class Venta(Base):
    __tablename__ = "ventas"

    id_venta = Column(Integer, primary_key=True, autoincrement=True)
    id_cliente = Column(Integer, ForeignKey("personas.id_persona"), nullable=True)
    id_usuario = Column(Integer, ForeignKey("usuarios.id_usuario"), nullable=True)
    tipo_comprobante = Column(String(20), nullable=False)
    serie_comprobante = Column(String(10), nullable=True)
    num_comprobante = Column(String(10), nullable=False)
    fecha_hora = Column(DateTime, default=get_utc_now)
    impuesto = Column(Numeric(4, 2), nullable=True)
    total = Column(Numeric(10, 2), nullable=False)
    estado = Column(String(20), nullable=True)

    cliente = relationship("Persona")
    usuario = relationship("Usuario")
    detalles = relationship("DetalleVenta", back_populates="venta")

class DetalleVenta(Base):
    __tablename__ = "detalle_ventas"

    id_detalle_venta = Column(Integer, primary_key=True, autoincrement=True)
    id_venta = Column(Integer, ForeignKey("ventas.id_venta"), nullable=True)
    id_producto = Column(Integer, ForeignKey("productos.id_producto"), nullable=True)
    cantidad = Column(Integer, nullable=False)
    precio_venta = Column(Numeric(10, 2), nullable=False)
    descuento = Column(Numeric(10, 2), default=0.00)

    venta = relationship("Venta", back_populates="detalles")
    producto = relationship("Producto")

class HistorialBackup(Base):
    __tablename__ = "historial_backups"

    id_backup = Column(Integer, primary_key=True, autoincrement=True)
    fecha = Column(DateTime, default=get_utc_now)
    nombre_archivo = Column(String(255), nullable=True)
    id_usuario = Column(Integer, ForeignKey("usuarios.id_usuario"), nullable=True)

    usuario = relationship("Usuario")
