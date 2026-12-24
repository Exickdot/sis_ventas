import logging
import os
import ssl
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

logger = logging.getLogger(__name__)

# Cargar variables de entorno desde la raiz del proyecto (.env) o entorno local
ROOT_ENV = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".env"))
load_dotenv(ROOT_ENV)
load_dotenv()

SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL")
if not SQLALCHEMY_DATABASE_URL:
    raise RuntimeError(
        "Falta la variable de entorno DATABASE_URL. "
        "Copia .env.example a .env y configura tu conexion a MySQL."
    )


def build_ssl_connect_args() -> dict:
    """Construye connect_args SSL validando certificados por defecto."""
    use_ssl = os.getenv("DB_SSL", "false").lower() in ("1", "true", "yes")
    if not use_ssl:
        return {}

    verify_ssl = os.getenv("DB_SSL_VERIFY", "true").lower() in ("1", "true", "yes")
    ca_file = os.getenv("DB_SSL_CA") or None

    if verify_ssl:
        ssl_ctx = ssl.create_default_context(cafile=ca_file)
        ssl_ctx.check_hostname = True
        ssl_ctx.verify_mode = ssl.CERT_REQUIRED
    else:
        logger.warning(
            "DB_SSL_VERIFY=false desactiva la verificacion de certificados SSL. "
            "No uses esta configuracion en produccion."
        )
        ssl_ctx = ssl.create_default_context()
        ssl_ctx.check_hostname = False
        ssl_ctx.verify_mode = ssl.CERT_NONE

    return {"ssl": ssl_ctx}


connect_args = build_ssl_connect_args()

engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
