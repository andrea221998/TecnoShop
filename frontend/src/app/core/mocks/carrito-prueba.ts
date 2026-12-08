import { HttpEvent, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CarritoCompleto } from '../models/carrito';
import { ARTICULOS_PRUEBA } from './articulos-prueba';
import { responder } from './respuesta-prueba';

/**
 * Simula GET, POST, PUT y DELETE de /carrito (docs/api.md §5) para trabajar la vista sin Flask.
 * Arranca con dos artículos para que la vista se pueda probar de una vez; vive en memoria.
 */
const INICIAL: [number, number][] = [
  [1, 2],
  [2, 1],
];

let lineas = new Map<number, number>(INICIAL);

export function reiniciarCarritoPrueba(): void {
  lineas = new Map(INICIAL);
}

export function manejarCarritoPrueba(
  req: HttpRequest<unknown>,
  ruta: string,
): Observable<HttpEvent<unknown>> | null {
  if (req.method === 'GET' && ruta === '/carrito') {
    return responder(200, carritoCompleto());
  }

  if (req.method === 'POST' && ruta === '/carrito/items') {
    return agregar(req.body as { articulo_id?: unknown; cantidad?: unknown } | null);
  }

  const item = ruta.match(/^\/carrito\/items\/(\d+)$/);
  if (!item) {
    return null;
  }
  const id = Number(item[1]);

  if (!lineas.has(id)) {
    return responder(404, fallo('NO_ESTA_EN_CARRITO', 'El artículo no está en el carrito'));
  }

  if (req.method === 'DELETE') {
    lineas.delete(id);
    return responder(200, carritoCompleto());
  }

  if (req.method === 'PUT') {
    const cantidad = (req.body as { cantidad?: unknown } | null)?.cantidad;
    if (typeof cantidad !== 'number' || !Number.isInteger(cantidad) || cantidad < 1) {
      return responder(
        400,
        fallo('DATOS_INVALIDOS', 'La cantidad debe ser un número entero mayor que 0'),
      );
    }
    const stock = ARTICULOS_PRUEBA.find((a) => a.id === id)?.stock ?? 0;
    if (cantidad > stock) {
      return responder(409, fallo('STOCK_INSUFICIENTE', `Solo hay ${stock} unidades disponibles`));
    }
    lineas.set(id, cantidad);
    return responder(200, carritoCompleto());
  }

  return null;
}

/** POST /carrito/items: suma a lo que ya había y nunca supera el stock (R05). */
function agregar(cuerpo: { articulo_id?: unknown; cantidad?: unknown } | null) {
  const id = cuerpo?.articulo_id;
  const cantidad = cuerpo?.cantidad;
  if (typeof id !== 'number' || !Number.isInteger(id)) {
    return responder(400, fallo('DATOS_INVALIDOS', 'articulo_id debe ser un número entero'));
  }
  if (typeof cantidad !== 'number' || !Number.isInteger(cantidad) || cantidad < 1) {
    return responder(
      400,
      fallo('DATOS_INVALIDOS', 'La cantidad debe ser un número entero mayor o igual a 1'),
    );
  }
  const articulo = ARTICULOS_PRUEBA.find((a) => a.id === id);
  if (!articulo) {
    return responder(404, fallo('ARTICULO_NO_EXISTE', 'El artículo no existe'));
  }
  const total = (lineas.get(id) ?? 0) + cantidad;
  if (total > articulo.stock) {
    const mensaje =
      articulo.stock === 0
        ? 'El artículo está agotado'
        : `Solo hay ${articulo.stock} unidades disponibles`;
    return responder(409, fallo('STOCK_INSUFICIENTE', mensaje));
  }
  lineas.set(id, total);
  return responder(201, carritoCompleto());
}

function carritoCompleto(): CarritoCompleto {
  const items = [...lineas].flatMap(([id, cantidad]) => {
    const a = ARTICULOS_PRUEBA.find((x) => x.id === id);
    return a
      ? [
          {
            articulo_id: a.id,
            nombre: a.nombre,
            imagen_url: a.imagen_url,
            cantidad,
            precio_unitario: a.precio,
            subtotal: a.precio * cantidad,
            stock: a.stock,
          },
        ]
      : [];
  });
  return {
    items,
    total_articulos: items.reduce((suma, i) => suma + i.cantidad, 0),
    total_pagar: items.reduce((suma, i) => suma + i.subtotal, 0),
  };
}

function fallo(codigo: string, mensaje: string) {
  return { error: { codigo, mensaje } };
}
