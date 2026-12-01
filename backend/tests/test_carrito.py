"""Pruebas de la T43 – criterios de aceptación de R05 y R06 y seguridad del carrito.

Datos de prueba (datos_prueba.sql):
  1 Galaxy A55      1.899.000  stock 10
  2 Galaxy S24      3.999.000  stock 0 (agotado)
  4 Audífonos Sony    259.000  stock 12
  5 JBL Flip 6        549.000  stock 7
"""
import os
import sqlite3

import pytest

from app import create_app
from app.db import init_db

DATOS_PRUEBA = os.path.join(os.path.dirname(__file__), "..", "datos_prueba.sql")


@pytest.fixture
def app(tmp_path):
    ruta_bd = str(tmp_path / "test.db")
    app = create_app({"TESTING": True, "DATABASE": ruta_bd})
    with app.app_context():
        init_db()
    with sqlite3.connect(ruta_bd) as conexion:
        with open(DATOS_PRUEBA, encoding="utf-8") as archivo:
            conexion.executescript(archivo.read())
    return app


def cliente_con_sesion(app, correo="ana@correo.com"):
    """Registra un usuario, inicia sesión y devuelve el cliente con sus cookies."""
    client = app.test_client()
    client.post("/api/auth/registro", json={"nombre": "Ana", "correo": correo, "contrasena": "Segura123"})
    client.post("/api/auth/login", json={"correo": correo, "contrasena": "Segura123"})
    return client


@pytest.fixture
def client(app):
    return cliente_con_sesion(app)


def csrf(client):
    return {"X-CSRF-TOKEN": client.get_cookie("csrf_access_token").value}


def agregar(client, articulo_id, cantidad):
    return client.post("/api/carrito/items", json={"articulo_id": articulo_id, "cantidad": cantidad},
                       headers=csrf(client))


# ---------- R06: carrito vacío y cálculo de totales ----------

def test_carrito_vacio(client):
    r = client.get("/api/carrito")
    assert r.status_code == 200
    assert r.get_json() == {"items": [], "total_articulos": 0, "total_pagar": 0}


def test_agregar_devuelve_carrito_completo(client):
    r = agregar(client, 1, 2)
    assert r.status_code == 201
    datos = r.get_json()
    assert datos["items"] == [{
        "articulo_id": 1, "nombre": "Galaxy A55", "imagen_url": "img/galaxy-a55.jpg",
        "cantidad": 2, "precio_unitario": 1899000, "subtotal": 3798000, "stock": 10,
    }]
    assert datos["total_articulos"] == 2
    assert datos["total_pagar"] == 3798000


def test_totales_con_varios_articulos(client):
    agregar(client, 4, 2)          # 2 × 259.000 = 518.000
    r = agregar(client, 5, 1)      # 1 × 549.000 = 549.000
    datos = r.get_json()
    assert datos["total_articulos"] == 3
    assert datos["total_pagar"] == 1067000


# ---------- R05: agregar con validación de stock ----------

def test_agregar_el_mismo_articulo_suma_la_cantidad(client):
    agregar(client, 1, 2)
    r = agregar(client, 1, 3)
    assert r.get_json()["items"][0]["cantidad"] == 5


def test_cantidad_mayor_al_stock_no_se_agrega(client):
    r = agregar(client, 5, 8)      # stock 7
    assert r.status_code == 409
    assert r.get_json()["error"]["mensaje"] == "Solo hay 7 unidades disponibles"
    assert client.get("/api/carrito").get_json()["items"] == []


def test_la_suma_tampoco_puede_superar_el_stock(client):
    agregar(client, 5, 5)
    r = agregar(client, 5, 3)      # 5 + 3 = 8 > 7
    assert r.status_code == 409
    assert client.get("/api/carrito").get_json()["items"][0]["cantidad"] == 5


def test_articulo_agotado(client):
    r = agregar(client, 2, 1)
    assert r.status_code == 409
    assert r.get_json()["error"]["mensaje"] == "El artículo está agotado"


@pytest.mark.parametrize("cantidad", [0, -1, 1.5, "2", True, None])
def test_cantidad_invalida(client, cantidad):
    r = agregar(client, 1, cantidad)
    assert r.status_code == 400
    assert r.get_json()["error"]["codigo"] == "DATOS_INVALIDOS"


def test_articulo_inexistente(client):
    r = agregar(client, 999, 1)
    assert r.status_code == 404
    assert r.get_json()["error"]["codigo"] == "ARTICULO_NO_EXISTE"


# ---------- R06: cambiar cantidad y eliminar ----------

def test_cambiar_cantidad_reemplaza_y_recalcula(client):
    agregar(client, 4, 2)
    r = client.put("/api/carrito/items/4", json={"cantidad": 5}, headers=csrf(client))
    assert r.status_code == 200
    datos = r.get_json()
    assert datos["items"][0]["cantidad"] == 5
    assert datos["total_pagar"] == 5 * 259000


def test_cambiar_cantidad_por_encima_del_stock(client):
    agregar(client, 5, 1)
    r = client.put("/api/carrito/items/5", json={"cantidad": 20}, headers=csrf(client))
    assert r.status_code == 409


def test_cambiar_cantidad_de_articulo_que_no_esta(client):
    r = client.put("/api/carrito/items/1", json={"cantidad": 2}, headers=csrf(client))
    assert r.status_code == 404
    assert r.get_json()["error"]["codigo"] == "NO_ESTA_EN_CARRITO"


def test_eliminar_y_queda_vacio(client):
    agregar(client, 1, 1)
    r = client.delete("/api/carrito/items/1", headers=csrf(client))
    assert r.status_code == 200
    assert r.get_json() == {"items": [], "total_articulos": 0, "total_pagar": 0}


def test_eliminar_articulo_que_no_esta(client):
    r = client.delete("/api/carrito/items/1", headers=csrf(client))
    assert r.status_code == 404


# ---------- Seguridad ----------

def test_sin_sesion_responde_401(app):
    anonimo = app.test_client()
    assert anonimo.get("/api/carrito").status_code == 401
    r = anonimo.post("/api/carrito/items", json={"articulo_id": 1, "cantidad": 1})
    assert r.status_code == 401   # Angular lo envía a iniciar sesión (R05)


def test_modificar_sin_csrf_responde_403(client):
    r = client.post("/api/carrito/items", json={"articulo_id": 1, "cantidad": 1})
    assert r.status_code == 403


def test_cada_usuario_ve_solo_su_carrito(app):
    ana = cliente_con_sesion(app, "ana@correo.com")
    luis = cliente_con_sesion(app, "luis@correo.com")
    agregar(ana, 1, 2)
    assert luis.get("/api/carrito").get_json()["items"] == []
    # Luis no puede borrar lo que está en el carrito de Ana
    assert luis.delete("/api/carrito/items/1", headers=csrf(luis)).status_code == 404
    assert ana.get("/api/carrito").get_json()["total_articulos"] == 2
