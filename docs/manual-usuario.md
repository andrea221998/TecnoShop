# Manual de usuario de TecnoShop

TecnoShop es un catálogo virtual de productos tecnológicos: celulares, computadores, audífonos y parlantes. Este manual explica cómo usarlo como cliente. Tarea T62.

Para instalarlo y encenderlo, ver [instalacion.md](instalacion.md).

## 1. Recorrido rápido

| Quiero… | Dónde |
| --- | --- |
| Ver todos los artículos | Página de inicio (Catálogo) |
| Buscar por nombre | Buscador del encabezado |
| Filtrar por marca, categoría o precio | Panel **Filtros**, a la izquierda del catálogo |
| Ver un artículo completo | Clic en su tarjeta |
| Crear una cuenta | **Registrarse**, en el encabezado |
| Entrar | **Iniciar sesión**, en el encabezado |
| Ver lo que voy a comprar | **Carrito**, en el encabezado (requiere sesión) |

## 2. Catálogo (R04, R07)

Al abrir TecnoShop aparece el catálogo completo. Cada tarjeta muestra la imagen, el nombre, el precio en pesos colombianos y el stock. Si un artículo no tiene unidades, su tarjeta dice **Agotado**.

Arriba de las tarjetas se ve cuántos artículos se están mostrando.

## 3. Buscar (R02)

1. Escribir parte del nombre en el buscador del encabezado, por ejemplo `galaxy`.
2. Presionar Enter.

No importan las mayúsculas ni las tildes: `audifonos` encuentra "Audífonos". Si nada coincide, aparece **Sin resultados**. Con el buscador vacío se ve todo el catálogo.

## 4. Filtrar (R03)

En el panel **Filtros**:

1. Elegir una **Marca** o una **Categoría** (o dejar "Todas").
2. Escribir un **precio mínimo** o **máximo** en pesos, solo números y sin puntos (por ejemplo `2000000`).
3. Presionar **Aplicar filtros**.

Solo aparecen los artículos que cumplen todos los filtros, y se pueden combinar con la búsqueda. Si el mínimo es mayor que el máximo, el panel avisa y no filtra.

**Limpiar filtros** quita los filtros y conserva lo que se buscó. Para ver todo el catálogo, también hay que borrar el buscador.

Los filtros quedan en la dirección de la página, así que el botón **atrás** del navegador los conserva y el enlace se puede compartir.

## 5. Ver un artículo (R04)

Al hacer clic en una tarjeta se abre la vista ampliada con:

- imagen grande,
- precio y stock disponible (o **Agotado**),
- descripción completa,
- tabla de características (batería, conexión, memoria…).

Para volver al catálogo: botón **Cerrar**, tecla **Escape** o el botón atrás del navegador.

## 6. Crear una cuenta e iniciar sesión (R01)

**Registrarse:** llenar nombre, correo y contraseña (mínimo 8 caracteres) y presionar **Crear cuenta**. Si el correo ya tiene cuenta, la página lo avisa.

**Iniciar sesión:** escribir correo y contraseña. Al entrar, el encabezado saluda con el nombre y muestra **Carrito** y **Cerrar sesión**.

## 7. Carrito (R06)

El carrito solo está disponible con la sesión iniciada. Para cada artículo muestra:

- imagen y nombre (clic para ver el artículo),
- **precio unitario**,
- **cantidad**, que se cambia con **−** y **+** o escribiendo el número,
- **subtotal** (precio × cantidad),
- botón **Eliminar**.

A la derecha, el **Resumen** muestra el total de artículos y el **total a pagar**. Cada vez que se cambia una cantidad o se elimina un artículo, los totales se recalculan solos.

Reglas:

- La cantidad mínima es 1. Para quitar un artículo se usa **Eliminar**.
- No se pueden pedir más unidades que el stock. Si se intenta, aparece "Solo hay N unidades disponibles" y la cantidad no cambia.
- Sin artículos, aparece **Tu carrito está vacío** con un enlace al catálogo.

## 8. Cerrar sesión

Botón **Cerrar sesión** en el encabezado. El carrito queda guardado en la cuenta para la próxima vez.
