import base64
import hashlib
import hmac
import json
import os
import time
from typing import Any, Dict, Optional

import bcrypt
from dotenv import load_dotenv

ROOT_ENV = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".env"))
load_dotenv(ROOT_ENV)
load_dotenv()

MIN_JWT_SECRET_LENGTH = 32
DEFAULT_JWT_EXPIRE_MINUTES = 480


def get_password_hash(password: str) -> str:
    """
    Toma una contrasena plana y devuelve su version hasheada con bcrypt.
    Rechaza contrasenas que superen el limite de 72 bytes de bcrypt.
    """
    pwd_bytes = password.encode("utf-8")
    if len(pwd_bytes) > 72:
        raise ValueError("La contraseña no puede superar los 72 bytes.")
    salt = bcrypt.gensalt()
    hashed_password = bcrypt.hashpw(pwd_bytes, salt)
    return hashed_password.decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Compara la contrasena plana con el hash bcrypt guardado.
    Devuelve False si el hash es invalido o la entrada supera 72 bytes.
    """
    if not plain_password or not hashed_password:
        return False
    try:
        password_byte_enc = plain_password.encode("utf-8")
        if len(password_byte_enc) > 72:
            return False
        hashed_password_byte_enc = hashed_password.encode("utf-8")
        return bcrypt.checkpw(password_byte_enc, hashed_password_byte_enc)
    except ValueError:
        return False


# Hash precalculado para mitigar diferencias de tiempo cuando el usuario no existe.
DUMMY_PASSWORD_HASH = get_password_hash("dummy-timing-mitigation-value")


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def _get_jwt_secret() -> bytes:
    secret = os.getenv("JWT_SECRET_KEY", "")
    if len(secret) < MIN_JWT_SECRET_LENGTH:
        raise RuntimeError(
            "Falta la variable de entorno JWT_SECRET_KEY o tiene menos de 32 caracteres. "
            "Configura JWT_SECRET_KEY en .env."
        )
    return secret.encode("utf-8")


def create_access_token(
    user_id: int,
    rol: str,
    nombre: str,
    expires_minutes: Optional[int] = None,
) -> str:
    """
    Genera un JWT firmado con HS256 (RFC 7519) usando libreria estandar.
    """
    if expires_minutes is None:
        raw_exp = os.getenv("JWT_EXPIRE_MINUTES", str(DEFAULT_JWT_EXPIRE_MINUTES))
        try:
            expires_minutes = int(raw_exp)
        except ValueError as exc:
            raise RuntimeError("JWT_EXPIRE_MINUTES debe ser un numero entero.") from exc
    if expires_minutes <= 0:
        raise ValueError("expires_minutes debe ser mayor que cero.")

    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": str(user_id),
        "rol": rol,
        "nombre": nombre,
        "iat": now,
        "exp": now + expires_minutes * 60,
    }

    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")

    secret = _get_jwt_secret()
    signature = hmac.new(secret, signing_input, hashlib.sha256).digest()
    signature_b64 = _b64url_encode(signature)
    return f"{header_b64}.{payload_b64}.{signature_b64}"


def decode_access_token(token: str) -> Dict[str, Any]:
    """
    Valida estructura, algoritmo HS256, firma HMAC en tiempo constante y expiracion.
    Lanza ValueError ante cualquier token invalido o expirado.
    """
    if not token or not isinstance(token, str):
        raise ValueError("Token ausente.")

    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Formato de token inválido.")

    header_b64, payload_b64, signature_b64 = parts
    try:
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
    except Exception as exc:
        raise ValueError("Encabezado de token inválido.") from exc

    if not isinstance(header, dict) or header.get("alg") != "HS256":
        raise ValueError("Algoritmo de token no permitido.")

    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    secret = _get_jwt_secret()
    expected_sig = hmac.new(secret, signing_input, hashlib.sha256).digest()
    expected_sig_b64 = _b64url_encode(expected_sig)

    if not hmac.compare_digest(signature_b64, expected_sig_b64):
        raise ValueError("Firma de token inválida.")

    try:
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception as exc:
        raise ValueError("Carga útil de token inválida.") from exc

    if not isinstance(payload, dict):
        raise ValueError("Carga útil de token inválida.")

    exp = payload.get("exp")
    if not isinstance(exp, (int, float)) or exp <= time.time():
        raise ValueError("Token expirado.")

    sub = payload.get("sub")
    if not sub or not str(sub).isdigit():
        raise ValueError("Sujeto de token inválido.")

    return payload
