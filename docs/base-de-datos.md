# Base de datos · TecnoShop

| Campo | Valor |
| --- | --- |
| Tarea | T63 – Actualizar la documentación técnica (BD) |
| Responsable | Johan Sotomayor (JSO) |
| Motor | SQLite 3 (archivo `backend/instance/tecnoshop.db`, no se sube al repositorio) |
| Esquema | [`backend/app/schema.sql`](../backend/app/schema.sql) (T19, JP) |
| Datos reales | [`backend/TECNOSHOP.db.sql`](../backend/TECNOSHOP.db.sql) (T26–T29, MH) |
| Requisitos | R01–R07 |

Este documento describe la base de datos **tal como está implementada**: tablas, relaciones, reglas de integridad, vistas y la forma correcta de crearla y cargarla.

---

## 1. Diagrama entidad-relación

```mermaid
erDiagram
    USUARIOS ||--o{ CARRITO_ITEMS : "tiene en su carrito"
    ARTICULOS ||--o{ CARRITO_ITEMS : "está en"
    ARTICULOS ||--o{ CARACTERISTICAS : "se describe con"
    CATEGORIAS ||--o{ ARTICULOS : agrupa
    MARCAS ||--o{ ARTICULOS : fabrica

    USUARIOS {
        int id PK
        text nombre
        text correo UK
        text contrasena_hash
        text fecha_registro
    }
    CATEGORIAS {
        int id PK
        text nombre UK
    }
    MARCAS {
        int id PK
        text nombre UK
    }
    ARTICULOS {
        int id PK
        text nombre
        text descripcion
        int precio
        int stock
        text imagen_url
        int categoria_id FK
        int marca_id FK
        text fecha_creacion
    }
    CARACTERISTICAS {
        int id PK
        int articulo_id FK
        text nombre
        text valor
    }
    CARRITO_ITEMS {
        int id PK
        int usuario_id FK
        int articulo_id FK
        int cantidad
        text fecha_agregado
    }
```

No hay tabla de pedidos ni de pagos: la confirmación de la compra está **fuera del alcance** del proyecto (plan, sección 1.4.2).

---

## 2. Tablas

### 2.1 `usuarios` (R01)

| Columna | Tipo | Reglas |
| --- | --- | --- |
| `id` | INTEGER | Llave primaria, autoincremental |
| `nombre` | TEXT | Obligatorio, no puede ser solo espacios |
| `correo` | TEXT | Obligatorio, **único sin distinguir mayúsculas** (`COLLATE NOCASE`), formato `algo@algo.algo` |
| `contrasena_hash` | TEXT | Obligatorio. Solo el *hash* de `werkzeug.security`; la contraseña nunca se guarda ni se devuelve |
| `fecha_registro` | TEXT | Se llena sola con la fecha y hora local |

El `UNIQUE` del correo es la garantía real de "Este correo ya tiene una cuenta": si dos registros llegan al tiempo, la base rechaza el segundo y la API responde `409 CORREO_EXISTE`.

### 2.2 `categorias` y `marcas` (R03, R07)

| Columna | Tipo | Reglas |
| --- | --- | --- |
| `id` | INTEGER | Llave primaria, autoincremental |
| `nombre` | TEXT | Obligatorio y único, sin distinguir mayúsculas |

Las 4 categorías del proyecto (Celulares, Computadores, Audífonos, Parlantes) vienen en el esquema. Las marcas llegan con los datos reales.

### 2.3 `articulos` (R02, R03, R04, R07)

| Columna | Tipo | Reglas |
| --- | --- | --- |
| `id` | INTEGER | Llave primaria, autoincremental |
| `nombre` | TEXT | Obligatorio, no vacío |
| `descripcion` | TEXT | Obligatoria, no vacía (vista ampliada, R04) |
| `precio` | INTEGER | Pesos colombianos, **entero y mayor que 0** (ej. `1899000`) |
| `stock` | INTEGER | Mayor o igual a 0. Con `0` el artículo se muestra **"Agotado"** |
| `imagen_url` | TEXT | Obligatoria, no vacía |
| `categoria_id` | INTEGER | Llave foránea a `categorias`. No se puede borrar una categoría que tenga artículos (`ON DELETE RESTRICT`) |
| `marca_id` | INTEGER | Llave foránea a `marcas`, con la misma regla |
| `fecha_creacion` | TEXT | Se llena sola |

### 2.4 `caracteristicas` (R04)

Especificaciones del artículo en forma *nombre: valor* (por ejemplo, "Batería: 5000 mAh").

| Columna | Tipo | Reglas |
| --- | --- | --- |
| `id` | INTEGER | Llave primaria |
| `articulo_id` | INTEGER | Llave foránea a `articulos`. Si se borra el artículo, se borran sus características (`ON DELETE CASCADE`) |
| `nombre`, `valor` | TEXT | Obligatorios, no vacíos |
| — | — | `UNIQUE (articulo_id, nombre)`: un artículo no repite una característica |

### 2.5 `carrito_items` (R05, R06)

Un carrito por usuario y una fila por artículo.

| Columna | Tipo | Reglas |
| --- | --- | --- |
| `id` | INTEGER | Llave primaria |
| `usuario_id` | INTEGER | Llave foránea a `usuarios` (`ON DELETE CASCADE`) |
| `articulo_id` | INTEGER | Llave foránea a `articulos` (`ON DELETE CASCADE`) |
| `cantidad` | INTEGER | Mayor o igual a 1 y **nunca mayor que el stock** (ver *triggers*) |
| `fecha_agregado` | TEXT | Se llena sola |
| — | — | `UNIQUE (usuario_id, articulo_id)`: agregar un artículo que ya está en el carrito actualiza la cantidad en lugar de crear otra fila |

---

## 3. Reglas de integridad

La base es la **segunda barrera**: la API valida primero y muestra el mensaje del criterio de aceptación; la base garantiza que un dato inválido nunca quede guardado aunque haya un error en el código.

| Regla | Cómo se garantiza | Requisito |
| --- | --- | --- |
| Correo único | `UNIQUE COLLATE NOCASE` en `usuarios.correo` | R01 |
| Sin campos vacíos | `CHECK (length(trim(campo)) > 0)` en nombres, descripción, imagen y características | R07 |
| Precio positivo y stock no negativo | `CHECK (precio > 0)`, `CHECK (stock >= 0)` | R04 |
| La cantidad del carrito no supera el stock | *Triggers* `trg_carrito_stock_insert` y `trg_carrito_stock_update`: abortan con `STOCK_INSUFICIENTE` | R05 |
| Cantidad mínima 1 | `CHECK (cantidad >= 1)` | R06 |
| Relaciones válidas | Llaves foráneas. **SQLite solo las revisa si cada conexión ejecuta `PRAGMA foreign_keys = ON`**; `get_db()` en `backend/app/db.py` lo hace siempre | Todos |

---

## 4. Vistas

Las vistas evitan repetir *joins* y cálculos en Python. La API lee de ellas.

| Vista | Qué devuelve | La usa |
| --- | --- | --- |
| `v_articulos` | Cada artículo con el nombre de su categoría y marca, y la bandera `agotado` (`1` si `stock = 0`) | `GET /api/articulos` y `GET /api/articulos/<id>` (R02, R04) |
| `v_carrito_detalle` | Las líneas del carrito con `precio_unitario`, `subtotal = cantidad × precio` y el `stock` actual | Rutas del carrito (R06) |
| `v_carrito_resumen` | Por usuario: `total_articulos` (suma de cantidades) y `total_pagar` | Rutas del carrito (R06) |

Como el precio se toma de `articulos` en cada consulta, los subtotales y el total siempre están al día y nunca se guardan duplicados.

### Índices

| Índice | Para qué |
| --- | --- |
| `idx_articulos_nombre` (`COLLATE NOCASE`) | Búsqueda por nombre (R02) |
| `idx_articulos_categoria`, `idx_articulos_marca`, `idx_articulos_precio` | Filtros por categoría, marca y rango de precio (R03) |
| `idx_caracteristicas_articulo` | Traer las características de un artículo |
| `idx_carrito_usuario` | Traer el carrito de un usuario |

### Búsqueda sin tildes

`get_db()` registra en cada conexión la función SQL `normalizar(texto)`, que pasa a minúsculas y quita las tildes ("Audífonos" → "audifonos"). La búsqueda usa `normalizar(nombre) LIKE ?`, con el texto del usuario siempre como parámetro (`?`), nunca dentro del SQL.

---

## 5. Datos cargados

`backend/TECNOSHOP.db.sql` contiene el catálogo real (T26–T29):

| Dato | Cantidad |
| --- | --- |
| Categorías | 4 (Celulares, Computadores, Audífonos, Parlantes) |
| Artículos | 20 (5 por categoría), precios de $63.000 a $2.099.900 |
| Marcas | 12 |
| Características | 60 (3 por artículo) |
| Usuarios y carrito | Vacíos: se llenan al usar la aplicación |

Cumple R07: 20 artículos, sin campos vacíos y sin llaves foráneas rotas (verificado con `PRAGMA foreign_key_check`).

**Observaciones para pruebas:**
- Ningún artículo tiene `stock = 0`. Para probar "Agotado" (R04) hay que bajar el stock de uno a mano (sección 6.3).
- Dos portátiles HP comparten la misma `imagen_url`.

---

## 6. Crear y cargar la base de datos

Los comandos se ejecutan dentro de `backend/`, con el entorno virtual activo.

### 6.1 Con los datos reales (para usar la aplicación)

`TECNOSHOP.db.sql` es un **volcado completo**: trae las mismas tablas, vistas, índices y *triggers* que `schema.sql` (se comprobó que las definiciones son idénticas) más los datos. Por eso se carga sobre una base **vacía**, **sin** ejecutar antes `init-db`:

```bash
# 1. Borrar la base anterior, si existe
rm -f instance/tecnoshop.db                     # PowerShell: Remove-Item instance\tecnoshop.db -ErrorAction Ignore

# 2. Cargar el volcado
python -c "import sqlite3,os; os.makedirs('instance',exist_ok=True); c=sqlite3.connect('instance/tecnoshop.db'); c.executescript(open('TECNOSHOP.db.sql',encoding='utf-8').read()); print(c.execute('select count(*) from articulos').fetchone()[0], 'artículos')"
```

Debe imprimir `20 artículos`.

> ⚠️ **No** ejecutar `flask --app app init-db` y luego `TECNOSHOP.db.sql`: `init-db` ya inserta las 4 categorías, el volcado intenta insertarlas otra vez con los mismos `id`, falla toda la transacción y **el catálogo queda vacío**.

### 6.2 Base vacía (solo el esquema)

```bash
flask --app app init-db
```

Borra y vuelve a crear las tablas desde `schema.sql`, con las 4 categorías y sin artículos.

### 6.3 Probar "Agotado"

```bash
python -c "import sqlite3; c=sqlite3.connect('instance/tecnoshop.db'); c.execute('update articulos set stock=0 where id=1'); c.commit()"
```

Para deshacerlo, se vuelve a cargar la base (6.1).

### 6.4 Verificar la base (T54)

```bash
python verificar_bd.py
```

Revisa el criterio de R07 (20 artículos o más, 5 por categoría, sin campos vacíos, cada artículo con características), los tipos de precio y stock, los nombres repetidos y las llaves foráneas. Termina con código 0 si todo pasa. La guía completa de instalación está en [`docs/instalacion.md`](instalacion.md) (T62).

### 6.5 Pruebas automáticas

`pytest` no usa `instance/tecnoshop.db`: cada prueba crea una base temporal con `init_db()` y, para el catálogo, le carga `backend/datos_prueba.sql` (5 artículos pequeños, uno con stock 0). Ese archivo es **solo para las pruebas**; no se carga en la base de la aplicación.

---

## 7. Convenciones

- Nombres de tablas y columnas en español, en minúsculas y con guion bajo, sin tildes (`precio_unitario`). La API usa esos mismos nombres en el JSON (`docs/api.md`).
- Precios enteros en pesos colombianos, sin decimales.
- Fechas como texto `AAAA-MM-DD HH:MM:SS` en hora local (`datetime('now', 'localtime')`).
- Todo cambio de esquema se hace en `schema.sql` **y** se regenera `TECNOSHOP.db.sql`, para que sigan siendo idénticos.

## Historial

| Versión | Fecha | Cambio | Autor |
| --- | --- | --- | --- |
| 1.0 | 05-12-2026 | Documento inicial de la base de datos implementada | JSO |
| 1.1 | 08-12-2026 | Agrega la verificación con `verificar_bd.py` (T54) y el enlace a la guía de instalación | JSO |
