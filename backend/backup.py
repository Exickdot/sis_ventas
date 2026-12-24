import logging
import os
import shutil
import subprocess
from datetime import datetime
from urllib.parse import urlparse
from database import SQLALCHEMY_DATABASE_URL

logger = logging.getLogger(__name__)


def _find_mysqldump() -> str:
    env_path = os.getenv("MYSQLDUMP_PATH")
    if env_path and os.path.exists(env_path):
        return env_path

    in_path = shutil.which("mysqldump")
    if in_path:
        return in_path

    default_win = r"C:\Program Files\MySQL\MySQL Server 9.7\bin\mysqldump.exe"
    if os.path.exists(default_win):
        return default_win

    return "mysqldump"


def _remove_partial_file(filepath: str) -> None:
    try:
        if os.path.exists(filepath):
            os.remove(filepath)
    except OSError:
        logger.warning("No se pudo eliminar el archivo de backup parcial: %s", filepath)


def generar_backup():
    uri = SQLALCHEMY_DATABASE_URL.replace("mysql+pymysql", "mysql")
    parsed = urlparse(uri)

    user = parsed.username or ""
    password = parsed.password or ""
    host = parsed.hostname or "localhost"
    port = str(parsed.port or 3306)
    database = parsed.path.lstrip("/")

    backup_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backups"))
    os.makedirs(backup_dir, exist_ok=True)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"eliosys_backup_{timestamp}.sql"
    filepath = os.path.join(backup_dir, filename)

    mysqldump_path = _find_mysqldump()
    use_ssl = os.getenv("DB_SSL", "false").lower() in ("1", "true", "yes")

    args = [
        mysqldump_path,
        f"--host={host}",
        f"--port={port}",
        f"--user={user}",
        "--set-gtid-purged=OFF",
        "--single-transaction",
        "--no-tablespaces",
    ]
    if use_ssl:
        args.append("--ssl-mode=REQUIRED")
    args.append(database)

    # Pasar la contrasena por variable de entorno en lugar de argumento CLI
    env = os.environ.copy()
    env["MYSQL_PWD"] = password

    try:
        with open(filepath, "w", encoding="utf-8") as outfile:
            subprocess.run(args, stdout=outfile, stderr=subprocess.PIPE, env=env, check=True)
        return {"success": True, "filepath": filepath, "filename": filename}
    except subprocess.CalledProcessError as e:
        error_msg = e.stderr.decode("utf-8", errors="ignore") if e.stderr else str(e)
        logger.error("Error al ejecutar mysqldump: %s", error_msg)
        _remove_partial_file(filepath)
        return {"success": False, "error": "Error al generar la copia de seguridad en el servidor."}
    except FileNotFoundError:
        logger.error("No se encontro mysqldump en la ruta configurada: %s", mysqldump_path)
        _remove_partial_file(filepath)
        return {"success": False, "error": "mysqldump no esta disponible en el servidor."}


if __name__ == "__main__":
    print(generar_backup())
