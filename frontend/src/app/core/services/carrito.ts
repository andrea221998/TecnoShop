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

  /** Reemplaza la cantidad del artículo (no la suma). */
  cambiarCantidad(articuloId: number, cantidad: number): Observable<CarritoCompleto> {
    return this.api.put<CarritoCompleto>(`/carrito/items/${articuloId}`, { cantidad });
  }

  eliminar(articuloId: number): Observable<CarritoCompleto> {
    return this.api.delete<CarritoCompleto>(`/carrito/items/${articuloId}`);
  }
}
