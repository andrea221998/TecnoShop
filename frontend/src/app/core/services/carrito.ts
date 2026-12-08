import { inject, Service } from '@angular/core';
import { Observable } from 'rxjs';
import { CarritoCompleto } from '../models/carrito';
import { Api } from './api';

/** Carrito del usuario con sesión (R06). El usuario sale siempre del token, nunca de la URL. */
@Service()
export class CarritoService {
  private readonly api = inject(Api);

  obtener(): Observable<CarritoCompleto> {
    return this.api.get<CarritoCompleto>('/carrito');
  }

  /** Agrega desde la vista ampliada (R05). Si ya estaba en el carrito, la API suma la cantidad. */
  agregar(articuloId: number, cantidad: number): Observable<CarritoCompleto> {
    return this.api.post<CarritoCompleto>('/carrito/items', { articulo_id: articuloId, cantidad });
  }

  /** Reemplaza la cantidad del artículo (no la suma). */
  cambiarCantidad(articuloId: number, cantidad: number): Observable<CarritoCompleto> {
    return this.api.put<CarritoCompleto>(`/carrito/items/${articuloId}`, { cantidad });
  }

  eliminar(articuloId: number): Observable<CarritoCompleto> {
    return this.api.delete<CarritoCompleto>(`/carrito/items/${articuloId}`);
  }
}
