"""Pruebas de la T54: el verificador detecta cada tipo de problema."""
import os
import sqlite3

import pytest

from verificar_bd import verificar

SCHEMA = os.path.join(os.path.dirname(__file__), "..", "app", "schema.sql")


@pytest.fixture
def bd(tmp_path):
    """BD válida: 20 artículos (5 por categoría), cada uno con una característica."""
    ruta = str(tmp_path / "v.db")
    c = sqlite3.connect(ruta)
    c.executescript(open(SCHEMA, encoding="utf-8").read())
    c.execute("INSERT INTO marcas (nombre) VALUES ('Marca')")
    for i in range(20):
        c.execute("""INSERT INTO articulos (nombre, descripcion, precio, stock, imagen_url, categoria_id, marca_id)
                     VALUES (?, 'Descripción', 100000, 5, ?, ?, 1)""",
                  (f"Artículo {i}", f"img/{i}.jpg", i % 4 + 1))
        c.execute("INSERT INTO caracteristicas (articulo_id, nombre, valor) VALUES (?, 'Color', 'Negro')", (i + 1,))
    c.commit()
    c.close()
    return ruta


def fallas(ruta, **kw):
    return [d for d, ok, _ in verificar(ruta, **kw) if not ok]


def test_bd_valida_pasa_todo(bd):
    assert fallas(bd) == []


def test_detecta_menos_de_20(bd):
    with sqlite3.connect(bd) as c:
        c.execute("DELETE FROM articulos WHERE id = 20")
    assert "Al menos 20 artículos" in fallas(bd)


def test_detecta_precio_guardado_como_texto(bd):
    with sqlite3.connect(bd) as c:   # 'abc' pasa el CHECK (precio > 0) por la afinidad de tipos
        c.execute("UPDATE articulos SET precio = 'abc' WHERE id = 1")
    assert "Precio > 0 y stock >= 0, guardados como enteros" in fallas(bd)


def test_detecta_articulo_sin_caracteristicas(bd):
    with sqlite3.connect(bd) as c:
        c.execute("DELETE FROM caracteristicas WHERE articulo_id = 3")
    assert "Cada artículo tiene al menos una característica" in fallas(bd)


def test_detecta_imagenes_faltantes(bd, tmp_path):
    carpeta = tmp_path / "assets"
    (carpeta / "img").mkdir(parents=True)
    for i in range(19):   # falta la imagen 19
        (carpeta / "img" / f"{i}.jpg").write_bytes(b"x")
    assert fallas(bd, carpeta_imagenes=str(carpeta)) == ["Todas las imágenes existen"]
