import sys
import os
from getpass import getpass

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from database import SessionLocal
from models import Usuario
from security import get_password_hash

def create_users():
    db = SessionLocal()
    try:
        # Administrador
        admin_login = os.getenv("ADMIN_LOGIN", "admin")
        existente = db.query(Usuario).filter(Usuario.login == admin_login).first()
        if existente:
            print(f"El usuario Administrador '{admin_login}' ya existe.")
        else:
            admin_password = os.getenv("ADMIN_PASSWORD") or getpass(f"Contrasena para '{admin_login}': ")
            nuevo_admin = Usuario(
                nombre=os.getenv("ADMIN_NAME", "Administrador"),
                login=admin_login,
                password=get_password_hash(admin_password),
                rol="Administrador",
                estado=True
            )
            db.add(nuevo_admin)
            db.commit()
            print(f"Usuario Administrador '{admin_login}' creado exitosamente.")

        # Cajero opcional (solo si se define CAJERO_LOGIN o se solicita)
        cajero_login = os.getenv("CAJERO_LOGIN")
        if cajero_login:
            existente_cajero = db.query(Usuario).filter(Usuario.login == cajero_login).first()
            if not existente_cajero:
                cajero_password = os.getenv("CAJERO_PASSWORD") or getpass(f"Contrasena para '{cajero_login}': ")
                nuevo_cajero = Usuario(
                    nombre=os.getenv("CAJERO_NAME", cajero_login),
                    login=cajero_login,
                    password=get_password_hash(cajero_password),
                    rol="Cajero",
                    estado=True
                )
                db.add(nuevo_cajero)
                db.commit()
                print(f"Usuario Cajero '{cajero_login}' creado exitosamente.")
    finally:
        db.close()

if __name__ == "__main__":
    create_users()
