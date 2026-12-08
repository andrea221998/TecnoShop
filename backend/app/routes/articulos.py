"""Catálogo de artículos – T30 (R02, R04, R07) y T42 (R03).

GET /api/articulos            lista, búsqueda por nombre (?q=) y filtros:
                              ?marca_id= &categoria_id= &precio_min= &precio_max=
GET /api/articulos/<id>       detalle para la vista ampliada
GET /api/categorias           opciones del filtro de categoría
GET /api/marcas               opciones del filtro de marca
"""
from flask import Blueprint, jsonify, request

from ..db import get_db, normalizar
from ..errores import error

bp = Blueprint("articulos", __name__, url_prefix="/api")

SELECT_ARTICULOS = """
    SELECT id, nombre, descripcion, precio, stock, imagen_url, agotado,
           marca_id, marca, categoria_id, categoria
    FROM v_articulos
"""


class FiltroInvalido(ValueError):
    """Un parámetro de la URL no es válido (se responde 400)."""


def _entero_opcional(args, nombre):
    """Lee un parámetro entero >= 0. Vacío o ausente -> None."""
    valor = args.get(nombre, "").strip()
    if not valor:
        return None
    # isdecimal() y no isdigit(): isdigit() acepta "²" y "³", que int() no sabe convertir.
    # isdecimal() solo acepta los dígitos que int() sí convierte. Rechaza negativos,
    # decimales y texto ("abc", "-5", "1.5").
    if not valor.isdecimal():
        raise FiltroInvalido(f"El parámetro {nombre} debe ser un número entero positivo")
    return int(valor)


def _filtros(args):
    """Convierte los parámetros de la URL en condiciones SQL y sus valores.

    El texto del usuario SIEMPRE va como parámetro (?), nunca dentro del SQL.
    Los filtros se combinan con AND: solo aparecen los artículos que cumplen todos.
    """
    condiciones, parametros = [], []

    # R02: búsqueda por nombre
    q = args.get("q", "").strip()
    if q:
        condiciones.append("normalizar(nombre) LIKE ?")
        parametros.append(f"%{normalizar(q)}%")

    # R03: búsqueda avanzada
    marca_id = _entero_opcional(args, "marca_id")
    categoria_id = _entero_opcional(args, "categoria_id")
    precio_min = _entero_opcional(args, "precio_min")
    precio_max = _entero_opcional(args, "precio_max")

    if precio_min is not None and precio_max is not None and precio_min > precio_max:
        raise FiltroInvalido("El precio mínimo no puede ser mayor que el precio máximo")

    if marca_id is not None:
        condiciones.append("marca_id = ?")
        parametros.append(marca_id)
    if categoria_id is not None:
        condiciones.append("categoria_id = ?")
        parametros.append(categoria_id)
    if precio_min is not None:
        condiciones.append("precio >= ?")
        parametros.append(precio_min)
    if precio_max is not None:
        condiciones.append("precio <= ?")
        parametros.append(precio_max)

    return condiciones, parametros


def _caracteristicas_por_articulo(db, ids):
    """Una sola consulta para todas las características (evita el problema N+1).

    Devuelve {articulo_id: [{"nombre": ..., "valor": ...}, ...]}
    """
    if not ids:
        return {}
    marcadores = ", ".join("?" for _ in ids)  # "?, ?, ?" (solo signos, nunca datos)
    filas = db.execute(
        f"SELECT articulo_id, nombre, valor FROM caracteristicas "
        f"WHERE articulo_id IN ({marcadores}) ORDER BY id",
        ids,
    ).fetchall()

    agrupadas = {}
    for fila in filas:
        agrupadas.setdefault(fila["articulo_id"], []).append(
            {"nombre": fila["nombre"], "valor": fila["valor"]}
        )
    return agrupadas


def _a_json(fila, caracteristicas, con_descripcion=False):
    """Convierte una fila de v_articulos en el objeto del contrato."""
    articulo = {
        "id": fila["id"],
        "nombre": fila["nombre"],
        "precio": fila["precio"],
        "stock": fila["stock"],
        "agotado": bool(fila["agotado"]),  # SQLite devuelve 0/1
        "imagen_url": fila["imagen_url"],
        "marca": {"id": fila["marca_id"], "nombre": fila["marca"]},
        "categoria": {"id": fila["categoria_id"], "nombre": fila["categoria"]},
        "caracteristicas": caracteristicas,
    }
    if con_descripcion:
        articulo["descripcion"] = fila["descripcion"]
    return articulo


@bp.get("/articulos")
def listar_articulos():
    db = get_db()
    try:
        condiciones, parametros = _filtros(request.args)
    except FiltroInvalido as e:
        return error("DATOS_INVALIDOS", str(e), 400)

    sql = SELECT_ARTICULOS
    if condiciones:
        sql += " WHERE " + " AND ".join(condiciones)
    sql += " ORDER BY categoria_id, nombre"

    filas = db.execute(sql, parametros).fetchall()
    caracteristicas = _caracteristicas_por_articulo(db, [f["id"] for f in filas])

    # Sin coincidencias -> 200 con [] (Angular muestra "Sin resultados")
    return jsonify([_a_json(f, caracteristicas.get(f["id"], [])) for f in filas])


@bp.get("/articulos/<int:articulo_id>")
def detalle_articulo(articulo_id):
    db = get_db()
    fila = db.execute(SELECT_ARTICULOS + " WHERE id = ?", (articulo_id,)).fetchone()
    if fila is None:
        return error("ARTICULO_NO_EXISTE", "El artículo no existe", 404)

    caracteristicas = _caracteristicas_por_articulo(db, [articulo_id])
    return jsonify(_a_json(fila, caracteristicas.get(articulo_id, []), con_descripcion=True))


@bp.get("/categorias")
def listar_categorias():
    filas = get_db().execute("SELECT id, nombre FROM categorias ORDER BY id").fetchall()
    return jsonify([{"id": f["id"], "nombre": f["nombre"]} for f in filas])


@bp.get("/marcas")
def listar_marcas():
    filas = get_db().execute("SELECT id, nombre FROM marcas ORDER BY nombre").fetchall()
    return jsonify([{"id": f["id"], "nombre": f["nombre"]} for f in filas])