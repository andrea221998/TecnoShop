import { CurrencyPipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap, tap } from 'rxjs';
import { ArticuloDetalle } from '../../core/models/articulo';
import { ErrorApi } from '../../core/models/error-api';
import { ArticulosService } from '../../core/services/articulos';
import { CarritoService } from '../../core/services/carrito';
import { SesionService } from '../../core/services/sesion';

interface EstadoDetalle {
  cargando: boolean;
  /** 'no-encontrado' cuando la API responde 404; 'red' para cualquier otro fallo. */
  error: 'no-encontrado' | 'red' | null;
  articulo: ArticuloDetalle | null;
}

const CARGANDO: EstadoDetalle = { cargando: true, error: null, articulo: null };
const NO_ENCONTRADO: EstadoDetalle = { cargando: false, error: 'no-encontrado', articulo: null };

/** Un id válido es un entero positivo; cualquier otra cosa en la URL se trata como "no existe". */
function idValido(id: string): boolean {
  return /^[1-9]\d*$/.test(id);
}

interface Aviso {
  tipo: 'exito' | 'error';
  mensaje: string;
}

/**
 * Vista ampliada del artículo (T27 · R04).
 * Se abre desde la imagen o el botón "Ver detalle" de la tarjeta del catálogo
 * y muestra la imagen grande, la descripción completa, las características y el stock.
 * "Cerrar" (o la tecla Escape) vuelve al catálogo conservando la búsqueda.
 *
 * T47 · R05: selector de cantidad (mínimo 1, máximo el stock) y "Agregar al carrito".
 * Si la cantidad supera el stock aparece un aviso y no se agrega nada; sin sesión,
 * envía a iniciar sesión y luego regresa a este artículo.
 */
@Component({
  selector: 'app-detalle-articulo',
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './detalle-articulo.html',
  styleUrl: './detalle-articulo.css',
  host: { '(document:keydown.escape)': 'cerrar()' },
})
export class DetalleArticulo {
  private readonly articulos = inject(ArticulosService);
  private readonly carrito = inject(CarritoService);
  private readonly sesion = inject(SesionService);
  private readonly router = inject(Router);

  /** `:id` de la ruta `articulo/:id` (llega por withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly imagenFallo = signal(false);
  protected readonly cantidad = signal(1);
  protected readonly agregando = signal(false);
  protected readonly aviso = signal<Aviso | null>(null);

  protected readonly estado = toSignal(
    toObservable(this.id).pipe(
      // Al cambiar de artículo, la imagen nueva merece su propio intento de carga.
      tap(() => {
        this.imagenFallo.set(false);
        this.cantidad.set(1);
        this.aviso.set(null);
      }),
      switchMap((id) =>
        !idValido(id)
          ? of(NO_ENCONTRADO)
          : this.articulos.obtener(Number(id)).pipe(
              map((articulo): EstadoDetalle => ({ cargando: false, error: null, articulo })),
              catchError((e: HttpErrorResponse) =>
                of<EstadoDetalle>({
                  cargando: false,
                  error: e.status === 404 ? 'no-encontrado' : 'red',
                  articulo: null,
                }),
              ),
              startWith(CARGANDO),
            ),
      ),
    ),
    { initialValue: CARGANDO },
  );

  /** Botones − / +: nunca bajan de 1 ni pasan del stock. */
  protected sumar(paso: number, stock: number): void {
    this.cantidad.update((c) => Math.min(Math.max(c + paso, 1), stock));
    this.aviso.set(null);
  }

  /** Cantidad escrita a mano: se valida al pulsar "Agregar al carrito". */
  protected escribir(evento: Event): void {
    this.cantidad.set(Number((evento.target as HTMLInputElement).value));
    this.aviso.set(null);
  }

  protected agregar(articulo: ArticuloDetalle): void {
    if (!this.sesion.iniciada()) {
      void this.router.navigate(['/iniciar-sesion'], {
        queryParams: { volver: `/articulo/${articulo.id}` },
      });
      return;
    }
    const cantidad = this.cantidad();
    if (!Number.isInteger(cantidad) || cantidad < 1) {
      this.aviso.set({ tipo: 'error', mensaje: 'La cantidad mínima es 1.' });
      return;
    }
    if (cantidad > articulo.stock) {
      this.aviso.set({
        tipo: 'error',
        mensaje: `Solo hay ${articulo.stock} unidades disponibles.`,
      });
      return;
    }

    this.agregando.set(true);
    this.aviso.set(null);
    this.carrito.agregar(articulo.id, cantidad).subscribe({
      next: () => {
        this.agregando.set(false);
        const unidades = cantidad === 1 ? '1 unidad agregada' : `${cantidad} unidades agregadas`;
        this.aviso.set({ tipo: 'exito', mensaje: `${unidades} al carrito.` });
      },
      error: (e: HttpErrorResponse) => {
        this.agregando.set(false);
        // 401: el interceptor de sesión vencida ya envía a iniciar sesión.
        if (e.status === 401) {
          return;
        }
        // 409 STOCK_INSUFICIENTE incluye lo que ya estaba en el carrito; la API trae el texto.
        const mensaje =
          (e.error as Partial<ErrorApi> | null)?.error?.mensaje ??
          'No se pudo agregar al carrito. Intenta de nuevo.';
        this.aviso.set({ tipo: 'error', mensaje });
      },
    });
  }

  /** Vuelve a la página anterior (el catálogo con su búsqueda) o al inicio. */
  protected cerrar(): void {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      this.router.navigateByUrl('/');
    }
  }
}
