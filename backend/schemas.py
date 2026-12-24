from datetime import date
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


# -----------------
# SCHEMAS DE PRODUCTOS
# -----------------
class ProductoBase(BaseModel):
    codigo: Optional[str] = Field(None, max_length=50)
    nombre: str = Field(..., min_length=1, max_length=100)
    id_categoria: Optional[int] = Field(None, gt=0)
    ubicacion: Optional[str] = Field(None, max_length=100)
    precio_compra: Optional[float] = Field(None, ge=0)
    precio_venta: float = Field(..., gt=0)
    stock: int = Field(..., ge=0)
    fecha_vencimiento: Optional[date] = None
    estado: Optional[bool] = True


class ProductoCreate(ProductoBase):
    pass


class ProductoResponse(ProductoBase):
    id_producto: int

    model_config = ConfigDict(from_attributes=True)


# -----------------
# SCHEMAS DE PERSONAS (CLIENTES/PROVEEDORES)
# -----------------
class PersonaBase(BaseModel):
    nombre: str = Field(..., min_length=1, max_length=100)
    tipo_documento: Optional[str] = Field(None, max_length=20)
    num_documento: Optional[str] = Field(None, max_length=20)
    direccion: Optional[str] = Field(None, max_length=100)
    telefono: Optional[str] = Field(None, max_length=20)
    email: Optional[str] = Field(None, max_length=100)


class PersonaCreate(PersonaBase):
    tipo_persona: Literal["Cliente", "Proveedor"] = "Cliente"


class PersonaResponse(PersonaBase):
    id_persona: int
    tipo_persona: str

    model_config = ConfigDict(from_attributes=True)


# -----------------
# SCHEMAS DE VENTAS Y CAJA (POS)
# -----------------
class DetalleVentaCreate(BaseModel):
    id_producto: int = Field(..., gt=0)
    cantidad: int = Field(..., gt=0)


class VentaCreate(BaseModel):
    id_cliente: int = Field(..., gt=0)
    tipo_comprobante: Literal["Boleta", "Factura"]
    detalles: List[DetalleVentaCreate] = Field(..., min_length=1)


class VentaReporteResponse(BaseModel):
    id_venta: int
    num_comprobante: str
    fecha: str
    cliente: str
    cajero: str
    total: float
    estado: str


class VentaDetalleResponse(BaseModel):
    producto: str
    cantidad: int
    precio_unitario: float
    subtotal: float


class VentaFullResponse(BaseModel):
    id_venta: int
    tipo_comprobante: str
    num_comprobante: str
    fecha: str
    cliente_nombre: str
    cliente_documento: str
    cliente_direccion: str
    cajero: str
    total: float
    detalles: List[VentaDetalleResponse]


# -----------------
# SCHEMAS DE LOGIN
# -----------------
class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=30)
    password: str = Field(..., min_length=1, max_length=72)
