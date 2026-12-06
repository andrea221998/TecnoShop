import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { CarritoCompleto, ItemCarrito } from '../../core/models/carrito';
import { ErrorApi } from '../../core/models/error-api';
import { CarritoService } from '../../core/services/carrito';

/**
 * Vista del carrito (T46 · R06).
 * Muestra cada artículo con cantidad, precio unitario y subtotal, más el total de artículos
 * y el total a pagar. Al cambiar una cantidad o eliminar un artículo, la API devuelve el carrito
 * ya recalculado y la vista solo lo vuelve a dibujar: Angular no suma nada.
 */
@Component({
  selector: 'app-carrito',
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './carrito.html',
  styleUrl: './carrito.css',
})
export class Carrito implements OnInit {
  private readonly servicio = inject(CarritoService);

  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal(false);
  protected readonly carrito = signal<CarritoCompleto | null>(null);
  /** Artículo que se está actualizando, para deshabilitar sus botones mientras responde la API. */
  protected readonly ocupado = signal<number | null>(null);
  /** Artículos cuya imagen no cargó: se muestra un recuadro en su lugar. */
  protected readonly sinImagen = signal<ReadonlySet<number>>(new Set());
  /** Aviso de un artículo concreto, por ejemplo "Solo hay 3 unidades disponibles". */
  protected readonly aviso = signal<{ articuloId: number; mensaje: string } | null>(null);

  ngOnInit(): void {
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.errorCarga.set(false);
    this.servicio.obtener().subscribe({
      next: (carrito) => {
        this.carrito.set(carrito);
        this.cargando.set(false);
      },
      error: () => {
        this.errorCarga.set(true);
        this.cargando.set(false);
      },
    });
  }

  protected cambiar(item: ItemCarrito, cantidad: number, campo?: HTMLInputElement): void {
    if (cantidad === item.cantidad) {
      return;
    }
    if (!Number.isInteger(cantidad) || cantidad < 1) {
      this.aviso.set({ articuloId: item.articulo_id, mensaje: 'La cantidad mínima es 1.' });
      return;
    }
    if (cantidad > item.stock) {
      this.aviso.set({
        articuloId: item.articulo_id,
        mensaje: `Solo hay ${item.stock} unidades disponibles.`,
      });
      return;
    }
    this.actualizar(item, this.servicio.cambiarCantidad(item.articulo_id, cantidad), campo);
  }

  /** Cuando el usuario escribe la cantidad a mano y sale del campo. */
  protected escribir(item: ItemCarrito, evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const cantidad = Number(campo.value);
    this.cambiar(item, cantidad, campo);
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > item.stock) {
      campo.value = String(item.cantidad);
    }
  }

  protected imagenFallo(articuloId: number): void {
    this.sinImagen.update((ids) => new Set(ids).add(articuloId));
  }

  protected eliminar(item: ItemCarrito): void {
    this.actualizar(item, this.servicio.eliminar(item.articulo_id));
  }

  /**
   * `campo` es el input de cantidad cuando el cambio se escribió a mano: si la API lo rechaza,
   * hay que devolverlo a la cantidad real (D02 #81). Angular no lo redibuja solo porque
   * `item.cantidad` no cambió.
   */
  private actualizar(
    item: ItemCarrito,
    peticion: Observable<CarritoCompleto>,
    campo?: HTMLInputElement,
  ): void {
    this.ocupado.set(item.articulo_id);
    this.aviso.set(null);
    peticion.subscribe({
      next: (carrito) => {
        this.carrito.set(carrito);
        this.ocupado.set(null);
      },
      error: (e: HttpErrorResponse) => {
        this.ocupado.set(null);
        if (campo) {
          campo.value = String(item.cantidad);
        }
        const mensaje =
          (e.error as Partial<ErrorApi> | null)?.error?.mensaje ??
          'No se pudo actualizar el carrito. Intenta de nuevo.';
        this.aviso.set({ articuloId: item.articulo_id, mensaje });
      },
    });
  }
}
