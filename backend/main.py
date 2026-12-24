import logging
import os
import threading
import time
from decimal import Decimal
from typing import Dict, List, Optional, Tuple

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

ROOT_ENV = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".env"))
load_dotenv(ROOT_ENV)
load_dotenv()

import models
import schemas
import security
from backup import generar_backup
from database import engine, get_db

logger = logging.getLogger(__name__)

app = FastAPI(title="Sistema de Ventas API")

# Configurar CORS con origenes explicitos (sin comodin junto a credenciales)
cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if origin.strip() and origin.strip() != "*"
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=["Content-Disposition"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


# Crear todas las tablas en la base de datos automaticamente
models.Base.metadata.create_all(bind=engine)

# -----------------
# AUTENTICACION, AUTORIZACION Y RATE LIMITING
# -----------------
bearer_scheme = HTTPBearer(auto_error=False)

LOGIN_MAX_FAILURES = 10
LOGIN_WINDOW_SECONDS = 300
_login_lock = threading.Lock()
_failed_login_attempts: Dict[str, List[Tuple[float, str]]] = {}


def _get_client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _prune_attempts(ip: str, now: float) -> List[Tuple[float, str]]:
    cutoff = now - LOGIN_WINDOW_SECONDS
    recent = [entry for entry in _failed_login_attempts.get(ip, []) if entry[0] > cutoff]
    if recent:
        _failed_login_attempts[ip] = recent
    else:
        _failed_login_attempts.pop(ip, None)
    return recent


def _is_rate_limited(ip: str) -> bool:
    now = time.monotonic()
    with _login_lock:
        return len(_prune_attempts(ip, now)) >= LOGIN_MAX_FAILURES


def _record_login_failure(ip: str, username: str) -> None:
    now = time.monotonic()
    with _login_lock:
        recent = _prune_attempts(ip, now)
        recent.append((now, username))
        _failed_login_attempts[ip] = recent


def _clear_login_failures(ip: str, username: str) -> None:
    now = time.monotonic()
    with _login_lock:
        recent = [entry for entry in _prune_attempts(ip, now) if entry[1] != username]
        if recent:
            _failed_login_attempts[ip] = recent
        else:
            _failed_login_attempts.pop(ip, None)


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> models.Usuario:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Autenticación requerida.")

    try:
        payload = security.decode_access_token(credentials.credentials)
    except ValueError:
        raise HTTPException(status_code=401, detail="Token inválido o expirado.")

    user_id = int(payload["sub"])
    usuario = (
        db.query(models.Usuario)
        .filter(models.Usuario.id_usuario == user_id)
        .first()
    )
    if not usuario or not usuario.estado:
        raise HTTPException(status_code=401, detail="Sesión inválida o cuenta inactiva.")
    return usuario


def require_roles(*allowed_roles: str):
    def _role_checker(
        current_user: models.Usuario = Depends(get_current_user),
    ) -> models.Usuario:
        if current_user.rol not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail="No tienes permisos para realizar esta acción.",
            )
        return current_user

    return _role_checker


# -----------------
# ENDPOINTS PUBLICOS
# -----------------
@app.get("/")
def read_root():
    return {"mensaje": "Bienvenido al Sistema de Ventas (API Backend en Python)"}


@app.post("/api/login")
def login(
    req: schemas.LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    client_ip = _get_client_ip(request)
    if _is_rate_limited(client_ip):
        return JSONResponse(
            status_code=429,
            content={
                "success": False,
                "mensaje": "Demasiados intentos fallidos. Intenta nuevamente más tarde.",
            },
        )

    usuario_db = (
        db.query(models.Usuario)
        .filter(models.Usuario.login == req.username)
        .first()
    )

    # Mitigar diferencias de tiempo y evitar enumeracion de usuarios
    stored_hash = usuario_db.password if usuario_db else security.DUMMY_PASSWORD_HASH
    password_ok = security.verify_password(req.password, stored_hash)

    if not usuario_db or not usuario_db.estado or not password_ok:
        _record_login_failure(client_ip, req.username)
        return JSONResponse(
            status_code=401,
            content={"success": False, "mensaje": "Credenciales inválidas."},
        )

    _clear_login_failures(client_ip, req.username)
    token = security.create_access_token(
        user_id=usuario_db.id_usuario,
        rol=usuario_db.rol,
        nombre=usuario_db.nombre,
    )
    return {
        "success": True,
        "token": token,
        "token_type": "bearer",
        "rol": usuario_db.rol,
        "nombre": usuario_db.nombre,
        "id_usuario": usuario_db.id_usuario,
    }


# -----------------
# ENDPOINTS DE PRODUCTOS
# -----------------
@app.get("/api/productos", response_model=List[schemas.ProductoResponse])
def get_productos(
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    return db.query(models.Producto).filter(models.Producto.estado == True).all()


@app.post("/api/productos", response_model=schemas.ProductoResponse)
def create_producto(
    prod: schemas.ProductoCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_roles("Administrador", "Almacenero")),
):
    nuevo_producto = models.Producto(**prod.model_dump())
    try:
        db.add(nuevo_producto)
        db.commit()
        db.refresh(nuevo_producto)
        return nuevo_producto
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="El código de producto ya existe.")


@app.put("/api/productos/{id_producto}", response_model=schemas.ProductoResponse)
def update_producto(
    id_producto: int,
    prod: schemas.ProductoCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_roles("Administrador", "Almacenero")),
):
    producto_db = (
        db.query(models.Producto)
        .filter(models.Producto.id_producto == id_producto)
        .first()
    )
    if not producto_db:
        raise HTTPException(status_code=404, detail="Producto no encontrado")

    update_data = prod.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(producto_db, key, value)

    try:
        db.commit()
        db.refresh(producto_db)
        return producto_db
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="El código de producto ya existe.")


@app.delete("/api/productos/{id_producto}")
def delete_producto(
    id_producto: int,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_roles("Administrador", "Almacenero")),
):
    producto_db = (
        db.query(models.Producto)
        .filter(models.Producto.id_producto == id_producto)
        .first()
    )
    if not producto_db:
        raise HTTPException(status_code=404, detail="Producto no encontrado")

    # Borrado logico
    producto_db.estado = False
    db.commit()
    return {"success": True, "mensaje": "Producto eliminado lógicamente"}


# -----------------
# ENDPOINTS DE CLIENTES (PERSONAS)
# -----------------
@app.get("/api/clientes", response_model=List[schemas.PersonaResponse])
def get_clientes(
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    return (
        db.query(models.Persona)
        .filter(models.Persona.tipo_persona == "Cliente")
        .all()
    )


@app.post("/api/clientes", response_model=schemas.PersonaResponse)
def create_cliente(
    cliente: schemas.PersonaCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_roles("Administrador")),
):
    payload = cliente.model_dump()
    payload["tipo_persona"] = "Cliente"
    nuevo_cliente = models.Persona(**payload)
    try:
        db.add(nuevo_cliente)
        db.commit()
        db.refresh(nuevo_cliente)
        return nuevo_cliente
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="El número de documento ya está registrado.",
        )


@app.put("/api/clientes/{id_persona}", response_model=schemas.PersonaResponse)
def update_cliente(
    id_persona: int,
    cliente: schemas.PersonaCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_roles("Administrador")),
):
    cliente_db = (
        db.query(models.Persona)
        .filter(
            models.Persona.id_persona == id_persona,
            models.Persona.tipo_persona == "Cliente",
        )
        .first()
    )
    if not cliente_db:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")

    update_data = cliente.model_dump(exclude_unset=True)
    update_data["tipo_persona"] = "Cliente"
    for key, value in update_data.items():
        setattr(cliente_db, key, value)

    try:
        db.commit()
        db.refresh(cliente_db)
        return cliente_db
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="El número de documento ya está registrado.",
        )


@app.delete("/api/clientes/{id_persona}")
def delete_cliente(
    id_persona: int,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_roles("Administrador")),
):
    cliente_db = (
        db.query(models.Persona)
        .filter(
            models.Persona.id_persona == id_persona,
            models.Persona.tipo_persona == "Cliente",
        )
        .first()
    )
    if not cliente_db:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")

    try:
        db.delete(cliente_db)
        db.commit()
        return {"success": True, "mensaje": "Cliente eliminado"}
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="No se puede eliminar el cliente porque tiene ventas asociadas.",
        )


# -----------------
# ENDPOINTS DE CAJA Y VENTAS (POS)
# -----------------
@app.post("/api/ventas")
def create_venta(
    venta_data: schemas.VentaCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_roles("Administrador", "Cajero", "Vendedor")),
):
    try:
        # 1. Verificar que el cliente exista
        cliente = (
            db.query(models.Persona)
            .filter(models.Persona.id_persona == venta_data.id_cliente)
            .first()
        )
        if not cliente:
            raise HTTPException(status_code=404, detail="Cliente no encontrado.")

        # 2. Agregar cantidades si el mismo producto aparece repetido
        cantidades_por_producto: Dict[int, int] = {}
        for detalle in venta_data.detalles:
            cantidades_por_producto[detalle.id_producto] = (
                cantidades_por_producto.get(detalle.id_producto, 0) + detalle.cantidad
            )

        # 3. Bloquear productos en orden determinista y calcular total con precio real de BD
        total_calculado = Decimal("0.00")
        productos_bloqueados: Dict[int, models.Producto] = {}

        for id_producto in sorted(cantidades_por_producto.keys()):
            cantidad_total = cantidades_por_producto[id_producto]
            producto = (
                db.query(models.Producto)
                .filter(models.Producto.id_producto == id_producto)
                .with_for_update()
                .first()
            )
            if not producto or not producto.estado:
                raise HTTPException(
                    status_code=404,
                    detail=f"Producto ID {id_producto} no encontrado.",
                )
            if producto.stock < cantidad_total:
                raise HTTPException(
                    status_code=400,
                    detail=f"Stock insuficiente para el producto: {producto.nombre}.",
                )

            precio_real = Decimal(str(producto.precio_venta))
            total_calculado += precio_real * cantidad_total
            productos_bloqueados[id_producto] = producto

        # 4. Generar correlativo con bloqueo sobre la ultima venta de la serie
        serie = "B001" if venta_data.tipo_comprobante == "Boleta" else "F001"
        ultima_venta = (
            db.query(models.Venta)
            .filter(models.Venta.serie_comprobante == serie)
            .order_by(models.Venta.id_venta.desc())
            .with_for_update()
            .first()
        )
        if ultima_venta and ultima_venta.num_comprobante and ultima_venta.num_comprobante.isdigit():
            siguiente_num = int(ultima_venta.num_comprobante) + 1
        else:
            siguiente_num = 1
        nuevo_correlativo = f"{siguiente_num:06d}"

        # 5. Crear la cabecera usando el usuario autenticado del JWT
        nueva_venta = models.Venta(
            id_cliente=venta_data.id_cliente,
            id_usuario=current_user.id_usuario,
            tipo_comprobante=venta_data.tipo_comprobante,
            serie_comprobante=serie,
            num_comprobante=nuevo_correlativo,
            total=total_calculado,
            estado="Completado",
        )
        db.add(nueva_venta)
        db.flush()

        # 6. Insertar detalles con precio de BD y descontar stock
        for id_producto, cantidad_total in cantidades_por_producto.items():
            producto = productos_bloqueados[id_producto]
            precio_real = Decimal(str(producto.precio_venta))
            nuevo_detalle = models.DetalleVenta(
                id_venta=nueva_venta.id_venta,
                id_producto=id_producto,
                cantidad=cantidad_total,
                precio_venta=precio_real,
            )
            db.add(nuevo_detalle)
            producto.stock -= cantidad_total

        db.commit()
        return {
            "success": True,
            "mensaje": "Venta procesada con éxito",
            "id_venta": nueva_venta.id_venta,
            "num_comprobante": f"{serie}-{nuevo_correlativo}",
            "total": float(total_calculado),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        logger.exception("Error inesperado al procesar la venta")
        raise HTTPException(
            status_code=500,
            detail="Error interno al procesar la venta.",
        )


@app.get("/api/ventas", response_model=List[schemas.VentaReporteResponse])
def get_ventas(
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_roles("Administrador", "Cajero", "Vendedor")),
):
    ventas_db = db.query(models.Venta).order_by(models.Venta.id_venta.desc()).all()
    resultado = []
    for v in ventas_db:
        resultado.append({
            "id_venta": v.id_venta,
            "num_comprobante": f"{v.serie_comprobante}-{v.num_comprobante}",
            "fecha": v.fecha_hora.strftime("%d/%m/%Y %H:%M") if v.fecha_hora else "",
            "cliente": v.cliente.nombre if v.cliente else "Público General",
            "cajero": v.usuario.nombre if v.usuario else "Desconocido",
            "total": float(v.total),
            "estado": v.estado or "Completado",
        })
    return resultado


@app.get("/api/ventas/{id_venta}", response_model=schemas.VentaFullResponse)
def get_venta_detalle(
    id_venta: int,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_roles("Administrador", "Cajero", "Vendedor")),
):
    v = db.query(models.Venta).filter(models.Venta.id_venta == id_venta).first()
    if not v:
        raise HTTPException(status_code=404, detail="Venta no encontrada")

    detalles = []
    for d in v.detalles:
        detalles.append({
            "producto": d.producto.nombre if d.producto else "Producto Eliminado",
            "cantidad": d.cantidad,
            "precio_unitario": float(d.precio_venta),
            "subtotal": float(d.cantidad * d.precio_venta),
        })

    return {
        "id_venta": v.id_venta,
        "tipo_comprobante": v.tipo_comprobante,
        "num_comprobante": f"{v.serie_comprobante}-{v.num_comprobante}",
        "fecha": v.fecha_hora.strftime("%d/%m/%Y %H:%M:%S") if v.fecha_hora else "",
        "cliente_nombre": v.cliente.nombre if v.cliente else "Público General",
        "cliente_documento": (v.cliente.num_documento or "-") if v.cliente else "-",
        "cliente_direccion": (v.cliente.direccion or "-") if v.cliente else "-",
        "cajero": v.usuario.nombre if v.usuario else "Desconocido",
        "total": float(v.total),
        "detalles": detalles,
    }


# -----------------
# ENDPOINT DE BACKUPS
# -----------------
@app.get("/api/backup")
def descargar_backup(
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_roles("Administrador")),
):
    res = generar_backup()
    if res["success"]:
        try:
            registro = models.HistorialBackup(
                nombre_archivo=res["filename"],
                id_usuario=current_user.id_usuario,
            )
            db.add(registro)
            db.commit()
        except Exception:
            db.rollback()
            logger.exception("No se pudo registrar el backup en historial_backups")

        return FileResponse(
            path=res["filepath"],
            media_type="application/sql",
            filename=res["filename"],
        )

    raise HTTPException(
        status_code=500,
        detail=res.get("error", "Error al generar la copia de seguridad."),
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000)
