import { HttpInterceptorFn, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ArticuloApi, ArticuloDetalle, ArticuloDetalleApi, Referencia } from '../models/articulo';
import { ARTICULOS_PRUEBA } from './articulos-prueba';
import { manejarAuthPrueba } from './auth-prueba';
import { manejarCarritoPrueba } from './carrito-prueba';
import { responder } from './respuesta-prueba';

/**
 * Simula los endpoints de la API con la forma exacta de docs/api.md (T20), para trabajar
 * el frontend sin Flask encendido.
 * Las peticiones que no reconoce siguen hacia Flask (por ejemplo GET /salud).
 * Solo se registra si `environment.usarDatosDePrueba` es true.
 */
export const datosPruebaInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }
  const ruta = req.url.slice(environment.apiUrl.length);

  if (req.method === 'GET' && ruta === '/articulos') {
    return responder(200, filtrarArticulos(ARTICULOS_PRUEBA, req.params));
  }

  if (req.method === 'GET' && ruta === '/marcas') {
    return responder(200, opciones(ARTICULOS_PRUEBA, 'marca_id', 'marca'));
  }

  if (req.method === 'GET' && ruta === '/categorias') {
    return responder(200, opciones(ARTICULOS_PRUEBA, 'categoria_id', 'categoria'));
  }

  const detalle = ruta.match(/^\/articulos\/(\d+)$/);
  if (req.method === 'GET' && detalle) {
    const articulo = ARTICULOS_PRUEBA.find((a) => a.id === Number(detalle[1]));
    return articulo
      ? responder(200, aDetalleApi(articulo))
      : responder(404, {
          error: { codigo: 'ARTICULO_NO_EXISTE', mensaje: 'El artículo no existe' },
        });
  }

  return manejarCarritoPrueba(req, ruta) ?? manejarAuthPrueba(req, ruta) ?? next(req);
};

/** Misma lógica que GET /api/articulos (R02, R03): sin mayúsculas ni tildes. */
export function filtrarArticulos(articulos: ArticuloDetalle[], params: HttpParams): ArticuloApi[] {
  const q = normalizar(params.get('q') ?? '');
  const categoria = numero(params.get('categoria_id'));
  const marca = numero(params.get('marca_id'));
  const precioMin = numero(params.get('precio_min'));
  const precioMax = numero(params.get('precio_max'));

  return articulos
    .filter((a) => !q || normalizar(a.nombre).includes(q))
    .filter((a) => categoria === undefined || a.categoria_id === categoria)
    .filter((a) => marca === undefined || a.marca_id === marca)
    .filter((a) => precioMin === undefined || a.precio >= precioMin)
    .filter((a) => precioMax === undefined || a.precio <= precioMax)
    .map((a) => {
      const { descripcion, ...lista } = aDetalleApi(a);
      return lista;
    });
}

/** Marcas o categorías sin repetir, ordenadas por nombre, como GET /api/marcas y /api/categorias. */
function opciones(
  articulos: ArticuloDetalle[],
  id: 'marca_id' | 'categoria_id',
  nombre: 'marca' | 'categoria',
): Referencia[] {
  const unicas = new Map(articulos.map((a) => [a[id], a[nombre]]));
  return [...unicas]
    .map(([clave, valor]) => ({ id: clave, nombre: valor }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
}

/** 'Audífonos' -> 'audifonos', igual que normalizar() en backend/app/db.py. */
function normalizar(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '');
}

function aDetalleApi(a: ArticuloDetalle): ArticuloDetalleApi {
  return {
    id: a.id,
    nombre: a.nombre,
    descripcion: a.descripcion,
    precio: a.precio,
    stock: a.stock,
    agotado: a.agotado,
    imagen_url: a.imagen_url,
    marca: { id: a.marca_id, nombre: a.marca },
    categoria: { id: a.categoria_id, nombre: a.categoria },
    caracteristicas: a.caracteristicas,
  };
}

function numero(valor: string | null): number | undefined {
  return valor === null || valor === '' ? undefined : Number(valor);
}
