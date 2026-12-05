/** Un renglón del carrito, tal como lo devuelve la API (docs/api.md §5). */
export interface ItemCarrito {
  articulo_id: number;
  nombre: string;
  imagen_url: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
  stock: number;
}

/**
 * "Carrito completo": toda ruta del carrito responde con él, ya recalculado.
 * Angular no suma nada, solo vuelve a dibujar.
 */
export interface CarritoCompleto {
  items: ItemCarrito[];
  total_articulos: number;
  total_pagar: number;
}

export const CARRITO_VACIO: CarritoCompleto = { items: [], total_articulos: 0, total_pagar: 0 };
