import { Component, effect, input, output, signal } from '@angular/core';
import { FiltrosArticulos, Referencia } from '../../core/models/articulo';

/** Lo que el panel controla: todo menos el texto del buscador (`q`). */
export type FiltrosPanel = Omit<FiltrosArticulos, 'q'>;

/**
 * Panel de filtros del catálogo (T45 · R03).
 * Filtra por marca, categoría y rango de precio. "Aplicar" emite los filtros elegidos
 * y "Limpiar filtros" pide volver al catálogo completo; el catálogo decide qué hacer
 * con eso (lo pone en la URL), así el panel no sabe nada de rutas ni de la API.
 */
@Component({
  selector: 'app-panel-filtros',
  templateUrl: './panel-filtros.html',
  styleUrl: './panel-filtros.css',
})
export class PanelFiltros {
  /** Filtros vigentes (los de la URL), para que el formulario arranque con ellos. */
  readonly filtros = input<FiltrosPanel>({});
  readonly marcas = input<Referencia[]>([]);
  readonly categorias = input<Referencia[]>([]);

  readonly aplicar = output<FiltrosPanel>();
  readonly limpiar = output<void>();

  protected readonly marcaId = signal('');
  protected readonly categoriaId = signal('');
  protected readonly precioMin = signal('');
  protected readonly precioMax = signal('');
  protected readonly error = signal<string | null>(null);

  constructor() {
    // Si la URL cambia (por ejemplo con "atrás"), el formulario se pone al día.
    effect(() => {
      const f = this.filtros();
      this.marcaId.set(texto(f.marca_id));
      this.categoriaId.set(texto(f.categoria_id));
      this.precioMin.set(texto(f.precio_min));
      this.precioMax.set(texto(f.precio_max));
      this.error.set(null);
    });
  }

  protected alAplicar(evento: Event): void {
    evento.preventDefault();
    const min = entero(this.precioMin());
    const max = entero(this.precioMax());

    if (min === null || max === null) {
      this.error.set('Escribe los precios como números enteros, sin puntos ni signos.');
      return;
    }
    if (min !== undefined && max !== undefined && min > max) {
      this.error.set('El precio mínimo no puede ser mayor que el precio máximo.');
      return;
    }

    this.error.set(null);
    this.aplicar.emit({
      marca_id: entero(this.marcaId()) ?? undefined,
      categoria_id: entero(this.categoriaId()) ?? undefined,
      precio_min: min,
      precio_max: max,
    });
  }

  protected alLimpiar(): void {
    this.marcaId.set('');
    this.categoriaId.set('');
    this.precioMin.set('');
    this.precioMax.set('');
    this.error.set(null);
    this.limpiar.emit();
  }

  /** Lee el valor de un campo del formulario a partir de su evento. */
  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement).value;
  }
}

function texto(valor: number | undefined): string {
  return valor === undefined ? '' : String(valor);
}

/** '' -> undefined (campo vacío), '1500000' -> 1500000, cualquier otra cosa -> null (inválido). */
function entero(valor: string): number | undefined | null {
  const limpio = valor.trim();
  if (limpio === '') {
    return undefined;
  }
  return /^\d+$/.test(limpio) ? Number(limpio) : null;
}
