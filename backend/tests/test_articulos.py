"""Pruebas de la T30 – criterios de aceptación de R02, R04 y R07."""
import os
import sqlite3

import pytest

from app import create_app
from app.db import init_db

DATOS_PRUEBA = os.path.join(os.path.dirname(__file__), "..", "datos_prueba.sql")


@pytest.fixture
def client(tmp_path):
    ruta_bd = str(tmp_path / "test.db")
    app = create_app({"TESTING": True, "DATABASE": ruta_bd})
    with app.app_context():
        init_db()
    with sqlite3.connect(ruta_bd) as conexion:
        with open(DATOS_PRUEBA, encoding="utf-8") as archivo:
            conexion.executescript(archivo.read())
    return app.test_client()


def nombres(respuesta):
    return [a["nombre"] for a in respuesta.get_json()]


# ---------- R02: búsqueda por nombre ----------

def test_sin_q_devuelve_todo_el_catalogo(client):
    r = client.get("/api/articulos")
    assert r.status_code == 200
    assert len(r.get_json()) == 5


def test_q_vacio_devuelve_todo_el_catalogo(client):
    assert len(client.get("/api/articulos?q=   ").get_json()) == 5


def test_busqueda_sin_importar_mayusculas(client):
    assert nombres(client.get("/api/articulos?q=GALAXY")) == ["Galaxy A55", "Galaxy S24"]


def test_busqueda_por_parte_del_nombre(client):
    assert nombres(client.get("/api/articulos?q=flip")) == ["Parlante JBL Flip 6"]


def test_busqueda_sin_importar_tildes(client):
    assert nombres(client.get("/api/articulos?q=audifonos")) == ["Audífonos Sony WH-CH520"]
    assert nombres(client.get("/api/articulos?q=AUDÍFONOS")) == ["Audífonos Sony WH-CH520"]


def test_sin_coincidencias_devuelve_lista_vacia(client):
    r = client.get("/api/articulos?q=xyz")
    assert r.status_code == 200
    assert r.get_json() == []


def test_busqueda_no_permite_inyeccion_sql(client):
    r = client.get("/api/articulos?q=' OR 1=1 --")
    assert r.status_code == 200
    assert r.get_json() == []


# ---------- R04 / R07: datos de cada artículo ----------

def test_articulo_tiene_todos_los_campos_del_contrato(client):
    articulo = client.get("/api/articulos?q=a55").get_json()[0]
    assert articulo == {
        "id": 1,
        "nombre": "Galaxy A55",
        "precio": 1899000,
        "stock": 10,
        "agotado": False,
        "imagen_url": "img/galaxy-a55.jpg",
        "marca": {"id": 1, "nombre": "Samsung"},
        "categoria": {"id": 1, "nombre": "Celulares"},
        "caracteristicas": [
            {"nombre": "Almacenamiento", "valor": "256 GB"},
            {"nombre": "Batería", "valor": "5000 mAh"},
        ],
    }


def test_stock_cero_aparece_agotado(client):
    articulo = client.get("/api/articulos?q=s24").get_json()[0]
    assert articulo["agotado"] is True


def test_detalle_incluye_descripcion(client):
    r = client.get("/api/articulos/3")
    assert r.status_code == 200
    datos = r.get_json()
    assert datos["nombre"] == "IdeaPad Slim 3"
    assert datos["descripcion"].startswith("Portátil")
    assert len(datos["caracteristicas"]) == 2


def test_detalle_inexistente_responde_404_con_formato(client):
    r = client.get("/api/articulos/999")
    assert r.status_code == 404
    assert r.get_json() == {
        "error": {"codigo": "ARTICULO_NO_EXISTE", "mensaje": "El artículo no existe"}
    }


def test_ruta_inexistente_responde_json(client):
    r = client.get("/api/no-existe")
    assert r.status_code == 404
    assert r.get_json()["error"]["codigo"] == "NO_ENCONTRADO"


# ---------- R03: búsqueda avanzada (T42) ----------
# Datos de prueba: Galaxy A55 (Samsung, Celulares, 1.899.000), Galaxy S24 (Samsung, Celulares, 3.999.000),
# IdeaPad (Lenovo, Computadores, 2.499.000), Sony (Audífonos, 259.000), JBL Flip 6 (Parlantes, 549.000)

def test_filtro_por_marca(client):
    assert nombres(client.get("/api/articulos?marca_id=1")) == ["Galaxy A55", "Galaxy S24"]


def test_filtro_por_categoria(client):
    assert nombres(client.get("/api/articulos?categoria_id=4")) == ["Parlante JBL Flip 6"]


def test_filtro_por_rango_de_precio_incluye_los_limites(client):
    r = client.get("/api/articulos?precio_min=549000&precio_max=2499000")
    assert nombres(r) == ["Galaxy A55", "IdeaPad Slim 3", "Parlante JBL Flip 6"]


def test_filtros_combinados_con_and(client):
    r = client.get("/api/articulos?marca_id=1&precio_max=2000000")
    assert nombres(r) == ["Galaxy A55"]


def test_filtros_combinados_con_busqueda_por_nombre(client):
    r = client.get("/api/articulos?q=galaxy&precio_min=3000000")
    assert nombres(r) == ["Galaxy S24"]


def test_filtros_sin_coincidencias_devuelven_lista_vacia(client):
    r = client.get("/api/articulos?marca_id=2&categoria_id=1")
    assert r.status_code == 200
    assert r.get_json() == []


def test_filtros_vacios_equivalen_a_limpiar_filtros(client):
    r = client.get("/api/articulos?q=&marca_id=&categoria_id=&precio_min=&precio_max=")
    assert len(r.get_json()) == 5


@pytest.mark.parametrize("consulta", [
    "precio_min=abc", "precio_max=-5", "precio_min=1.5", "marca_id=uno",
    "precio_min=3000000&precio_max=1000",
])
def test_filtros_invalidos_responden_400(client, consulta):
    r = client.get(f"/api/articulos?{consulta}")
    assert r.status_code == 400
    assert r.get_json()["error"]["codigo"] == "DATOS_INVALIDOS"


@pytest.mark.parametrize("valor", ["²", "³", "¹"])
def test_digitos_superindice_responden_400_y_no_500(client, valor):
    # isdigit() los acepta, pero int() falla: antes de la corrección respondía 500
    r = client.get("/api/articulos", query_string={"precio_max": valor})
    assert r.status_code == 400
    assert r.get_json()["error"]["codigo"] == "DATOS_INVALIDOS"


def test_listar_categorias(client):
    assert [c["nombre"] for c in client.get("/api/categorias").get_json()] == [
        "Celulares", "Computadores", "Audífonos", "Parlantes"]


def test_listar_marcas_en_orden_alfabetico(client):
    assert [m["nombre"] for m in client.get("/api/marcas").get_json()] == [
        "JBL", "Lenovo", "Samsung", "Sony"]