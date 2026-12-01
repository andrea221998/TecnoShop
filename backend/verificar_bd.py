"""Verificación de la base de datos del catálogo – T54 (R07).

Comprueba el criterio de aceptación de R07 y la integridad de la BD:
  - al menos 20 artículos y al menos 5 por categoría
  - ningún campo vacío (nombre, descripción, imagen) y precio/stock válidos
  - precio y stock guardados realmente como enteros (afinidad de tipos de SQLite)
  - cada artículo con al menos una característica
  - sin nombres repetidos
  - llaves foráneas e integridad del archivo
  - (opcional) que cada imagen exista en la carpeta del frontend

Uso (desde backend/):
    python verificar_bd.py
    python verificar_bd.py instance/tecnoshop.db --imagenes ../frontend/src/assets
Devuelve código de salida 0 si todo pasa y 1 si algo falla.
"""
import argparse
import os
import sqlite3
import sys

MIN_ARTICULOS = 20
MIN_POR_CATEGORIA = 5


def verificar(ruta_bd, carpeta_imagenes=None):
    conexion = sqlite3.connect(ruta_bd)
    conexion.row_factory = sqlite3.Row
    resultados = []   # (descripción, ok, detalle)

    def chequeo(descripcion, ok, detalle=""):
        resultados.append((descripcion, ok, detalle))

    total = conexion.execute("SELECT COUNT(*) FROM articulos").fetchone()[0]
    chequeo(f"Al menos {MIN_ARTICULOS} artículos", total >= MIN_ARTICULOS, f"hay {total}")

    # LEFT JOIN para que también aparezcan las categorías con 0 artículos
    por_categoria = conexion.execute("""
        SELECT c.nombre, COUNT(a.id) AS cantidad
        FROM categorias c LEFT JOIN articulos a ON a.categoria_id = c.id
        GROUP BY c.id ORDER BY c.id""").fetchall()
    faltan = [f"{f['nombre']}: {f['cantidad']}" for f in por_categoria if f["cantidad"] < MIN_POR_CATEGORIA]
    chequeo(f"Al menos {MIN_POR_CATEGORIA} artículos por categoría", not faltan, ", ".join(faltan))

    vacios = conexion.execute("""
        SELECT id, nombre FROM articulos
        WHERE trim(coalesce(nombre, '')) = '' OR trim(coalesce(descripcion, '')) = ''
           OR trim(coalesce(imagen_url, '')) = ''""").fetchall()
    chequeo("Sin nombre, descripción ni imagen vacíos", not vacios,
            ", ".join(f"id {f['id']}" for f in vacios))

    # typeof() revela lo que SQLite guardó realmente: 'abc' en una columna INTEGER sería 'text'
    tipos_malos = conexion.execute("""
        SELECT id, nombre FROM articulos
        WHERE typeof(precio) <> 'integer' OR typeof(stock) <> 'integer'
           OR precio <= 0 OR stock < 0""").fetchall()
    chequeo("Precio > 0 y stock >= 0, guardados como enteros", not tipos_malos,
            ", ".join(f"id {f['id']} ({f['nombre']})" for f in tipos_malos))

    sin_caracteristicas = conexion.execute("""
        SELECT a.id, a.nombre FROM articulos a
        WHERE NOT EXISTS (SELECT 1 FROM caracteristicas c WHERE c.articulo_id = a.id)""").fetchall()
    chequeo("Cada artículo tiene al menos una característica", not sin_caracteristicas,
            ", ".join(f"id {f['id']} ({f['nombre']})" for f in sin_caracteristicas))

    repetidos = conexion.execute("""
        SELECT nombre, COUNT(*) AS veces FROM articulos
        GROUP BY lower(trim(nombre)) HAVING COUNT(*) > 1""").fetchall()
    chequeo("Sin artículos repetidos", not repetidos,
            ", ".join(f"{f['nombre']} ×{f['veces']}" for f in repetidos))

    llaves = conexion.execute("PRAGMA foreign_key_check").fetchall()
    chequeo("Llaves foráneas válidas", not llaves, f"{len(llaves)} filas huérfanas" if llaves else "")

    integridad = conexion.execute("PRAGMA integrity_check").fetchone()[0]
    chequeo("Integridad del archivo", integridad == "ok", "" if integridad == "ok" else integridad)

    if carpeta_imagenes:
        faltantes = [f["imagen_url"] for f in conexion.execute("SELECT imagen_url FROM articulos")
                     if not os.path.isfile(os.path.join(carpeta_imagenes, f["imagen_url"]))]
        chequeo("Todas las imágenes existen", not faltantes, ", ".join(faltantes))

    conexion.close()
    return resultados


def main():
    parser = argparse.ArgumentParser(description="Verifica la base de datos de TecnoShop (T54)")
    parser.add_argument("bd", nargs="?", default=os.path.join("instance", "tecnoshop.db"))
    parser.add_argument("--imagenes", help="carpeta donde están las imágenes del frontend")
    args = parser.parse_args()

    if not os.path.isfile(args.bd):
        print(f"No existe la base de datos: {args.bd}")
        return 1

    resultados = verificar(args.bd, args.imagenes)
    print(f"Verificación de {args.bd}\n")
    for descripcion, ok, detalle in resultados:
        print(f"  [{'OK' if ok else 'FALLA'}] {descripcion}" + (f" -> {detalle}" if detalle else ""))
    fallas = sum(1 for _, ok, _ in resultados if not ok)
    print(f"\n{len(resultados) - fallas} de {len(resultados)} comprobaciones correctas.")
    return 1 if fallas else 0


if __name__ == "__main__":
    sys.exit(main())
