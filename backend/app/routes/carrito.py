"""Carrito de compras – T43 (R05, R06).

Todas las rutas requieren sesión (JWT). POST, PUT y DELETE exigen además el
encabezado X-CSRF-TOKEN (doble envío), según docs/api.md.

GET    /api/carrito                        carrito completo
POST   /api/carrito/items                  agregar (suma si ya está)      -> 201
PUT    /api/carrito/items/<articulo_id>    cambiar la cantidad (reemplaza)
DELETE /api/carrito/items/<articulo_id>    eliminar el artículo del carrito

Todas responden con el carrito completo y ya recalculado.
El usuario sale SIEMPRE del token: ninguna ruta recibe usuario_id (evita IDOR).
"""
import sqlite3

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from ..db import get_db
from ..errores import error

bp = Blueprint("carrito", __name__, url_prefix="/api/carrito")


# ---------------------------------------------------------------- auxiliares

def _usuario_id():
    return int(get_jwt_identity())   # el token guarda la identidad como texto


def _carrito_completo(db, usuario_id):
    """Arma el objeto "carrito completo" del contrato desde las vistas de la BD."""
    filas = db.execute(
        """SELECT articulo_id, nombre, imagen_url, cantidad, precio_unitario, subtotal, stock
           FROM v_carrito_detalle WHERE usuario_id = ? ORDER BY nombre""",
        (usuario_id,),
    ).fetchall()
    items = [dict(f) for f in filas]   # sqlite3.Row -> dict con las mismas columnas
    return {
        "items": items,
        "total_articulos": sum(i["cantidad"] for i in items),
        "total_pagar": sum(i["subtotal"] for i in items),
    }


def _cantidad_valida(datos):
    """Devuelve la cantidad si es un entero >= 1; si no, None.

    bool se excluye a propósito: en Python True es un int (True == 1).
    """
    cantidad = datos.get("cantidad") if isinstance(datos, dict) else None
    if isinstance(cantidad, bool) or not isinstance(cantidad, int) or cantidad < 1:
        return None
    return cantidad


def _stock_insuficiente(stock):
    if stock == 0:
        return error("STOCK_INSUFICIENTE", "El artículo está agotado", 409)
    return error("STOCK_INSUFICIENTE", f"Solo hay {stock} unidades disponibles", 409)


def _stock_de(db, articulo_id):
    fila = db.execute("SELECT stock FROM articulos WHERE id = ?", (articulo_id,)).fetchone()
    return None if fila is None else fila["stock"]


def _cantidad_actual(db, usuario_id, articulo_id):
    fila = db.execute(
        "SELECT cantidad FROM carrito_items WHERE usuario_id = ? AND articulo_id = ?",
        (usuario_id, articulo_id),
    ).fetchone()
    return None if fila is None else fila["cantidad"]


# ------------------------------------------------------------------- rutas

@bp.get("")
@jwt_required()
def ver_carrito():
    return jsonify(_carrito_completo(get_db(), _usuario_id()))


@bp.post("/items")
@jwt_required()
def agregar_item():
    datos = request.get_json(silent=True)
    articulo_id = datos.get("articulo_id") if isinstance(datos, dict) else None
    if isinstance(articulo_id, bool) or not isinstance(articulo_id, int):
        return error("DATOS_INVALIDOS", "articulo_id debe ser un número entero", 400)
    cantidad = _cantidad_valida(datos)
    if cantidad is None:
        return error("DATOS_INVALIDOS", "La cantidad debe ser un número entero mayor o igual a 1", 400)

    db = get_db()
    usuario_id = _usuario_id()
    stock = _stock_de(db, articulo_id)
    if stock is None:
        return error("ARTICULO_NO_EXISTE", "El artículo no existe", 404)

    # Si ya está en el carrito, la cantidad final es la suma (R05)
    actual = _cantidad_actual(db, usuario_id, articulo_id) or 0
    if actual + cantidad > stock:
        return _stock_insuficiente(stock)

    try:
        # UPSERT: inserta, o suma si el par (usuario, artículo) ya existe
        db.execute(
            """INSERT INTO carrito_items (usuario_id, articulo_id, cantidad) VALUES (?, ?, ?)
               ON CONFLICT (usuario_id, articulo_id)
               DO UPDATE SET cantidad = cantidad + excluded.cantidad""",
            (usuario_id, articulo_id, cantidad),
        )
        db.commit()
    except sqlite3.IntegrityError:
        # Segunda barrera: el trigger de la BD (por si el stock cambió entre la consulta y el INSERT)
        db.rollback()
        return _stock_insuficiente(_stock_de(db, articulo_id))

    return jsonify(_carrito_completo(db, usuario_id)), 201


@bp.put("/items/<int:articulo_id>")
@jwt_required()
def cambiar_cantidad(articulo_id):
    cantidad = _cantidad_valida(request.get_json(silent=True))
    if cantidad is None:
        return error("DATOS_INVALIDOS", "La cantidad debe ser un número entero mayor o igual a 1", 400)

    db = get_db()
    usuario_id = _usuario_id()
    if _cantidad_actual(db, usuario_id, articulo_id) is None:
        return error("NO_ESTA_EN_CARRITO", "El artículo no está en el carrito", 404)

    stock = _stock_de(db, articulo_id)
    if cantidad > stock:
        return _stock_insuficiente(stock)

    try:
        db.execute(
            "UPDATE carrito_items SET cantidad = ? WHERE usuario_id = ? AND articulo_id = ?",
            (cantidad, usuario_id, articulo_id),
        )
        db.commit()
    except sqlite3.IntegrityError:
        db.rollback()
        return _stock_insuficiente(_stock_de(db, articulo_id))

    return jsonify(_carrito_completo(db, usuario_id))


@bp.delete("/items/<int:articulo_id>")
@jwt_required()
def eliminar_item(articulo_id):
    db = get_db()
    usuario_id = _usuario_id()
    cursor = db.execute(
        "DELETE FROM carrito_items WHERE usuario_id = ? AND articulo_id = ?",
        (usuario_id, articulo_id),
    )
    db.commit()
    if cursor.rowcount == 0:   # no había nada que borrar
        return error("NO_ESTA_EN_CARRITO", "El artículo no está en el carrito", 404)
    return jsonify(_carrito_completo(db, usuario_id))
