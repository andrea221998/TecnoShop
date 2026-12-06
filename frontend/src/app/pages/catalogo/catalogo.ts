import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { catchError, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { FiltrosPanel, PanelFiltros } from '../../components/panel-filtros/panel-filtros';
import { TarjetaArticulo } from '../../components/tarjeta-articulo/tarjeta-articulo';
import { Articulo, FiltrosArticulos } from '../../core/models/articulo';
import { ArticulosService } from '../../core/services/articulos';

interface EstadoCatalogo {
  cargando: boolean;
  error: boolean;
  articulos: Articulo[];
}

const CARGANDO: EstadoCatalogo = { cargando: true, error: false, articulos: [] };

/**
 * Catálogo con buscador (T32 · R02, R04, R07) y panel de filtros (T45 · R03).
 * El texto buscado y los filtros viajan en la URL (`/?q=galaxy&marca_id=1&precio_max=2000000`),
 * así el buscador del encabezado funciona desde cualquier vista y el botón "atrás"
 * conserva la búsqueda y los filtros.
 */
@Component({
  selector: 'app-catalogo',
  imports: [PanelFiltros, TarjetaArticulo],
  templateUrl: './catalogo.html',
  styleUrl: './catalogo.css',
})
export class Catalogo {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly articulos = inject(ArticulosService);

  private readonly filtros$ = this.route.queryParamMap.pipe(
    map(leerFiltros),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
  );

  protected readonly filtros = toSignal(this.filtros$, { initialValue: {} as FiltrosArticulos });

  /** D02 (#78): si no cargan las marcas o categorías, la persona debe saber que los filtros fallaron. */
  protected readonly errorFiltros = signal(false);

  protected readonly marcas = toSignal(
    this.articulos.marcas().pipe(catchError(() => this.sinOpciones())),
    {
      initialValue: [],
    },
  );

  protected readonly categorias = toSignal(
    this.articulos.categorias().pipe(catchError(() => this.sinOpciones())),
    { initialValue: [] },
  );

  protected readonly estado = toSignal(
    this.filtros$.pipe(
      switchMap((filtros) =>
        this.articulos.buscar(filtros).pipe(
          map((articulos): EstadoCatalogo => ({ cargando: false, error: false, articulos })),
          catchError(() => of<EstadoCatalogo>({ cargando: false, error: true, articulos: [] })),
          startWith(CARGANDO),
        ),
      ),
    ),
    { initialValue: CARGANDO },
  );

  /** Pone los filtros en la URL y conserva lo que haya en el buscador. */
  protected aplicarFiltros(filtros: FiltrosPanel): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: this.filtros().q || null, ...nulos(filtros) },
    });
  }

  /**
   * R03: "Limpiar filtros" quita los filtros y vuelve al catálogo completo de esa búsqueda.
   * D03 (#79): conserva el texto buscado, igual que aplicarFiltros(); el buscador tiene su propio botón.
   */
  protected limpiarFiltros(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: this.filtros().q || null },
    });
  }

  private sinOpciones() {
    this.errorFiltros.set(true);
    return of([]);
  }
}

/** Lee `q` y los filtros de la URL; los que faltan o no son números quedan sin definir. */
function leerFiltros(params: ParamMap): FiltrosArticulos {
  const filtros: FiltrosArticulos = {};
  const q = (params.get('q') ?? '').trim();
  if (q) {
    filtros.q = q;
  }
  for (const clave of ['marca_id', 'categoria_id', 'precio_min', 'precio_max'] as const) {
    const valor = params.get(clave);
    if (valor !== null && /^\d+$/.test(valor)) {
      filtros[clave] = Number(valor);
    }
  }
  return filtros;
}

/** Los filtros vacíos se mandan como null para que el router los quite de la URL. */
function nulos(filtros: FiltrosPanel): Record<string, number | null> {
  return {
    marca_id: filtros.marca_id ?? null,
    categoria_id: filtros.categoria_id ?? null,
    precio_min: filtros.precio_min ?? null,
    precio_max: filtros.precio_max ?? null,
  };
}
