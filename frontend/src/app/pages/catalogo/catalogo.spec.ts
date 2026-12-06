import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Params, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Articulo } from '../../core/models/articulo';
import { ArticulosService } from '../../core/services/articulos';
import { Catalogo } from './catalogo';

const ARTICULO = { id: 1, nombre: 'Samsung Galaxy A17', precio: 479900, stock: 3 } as Articulo;

function crear(
  q: string | Params,
  respuesta: ReturnType<ArticulosService['buscar']>,
  marcas: ReturnType<ArticulosService['marcas']> = of([{ id: 1, nombre: 'Samsung' }]),
) {
  const buscar = vi.fn().mockReturnValue(respuesta);
  const params = typeof q === 'string' ? (q ? { q } : {}) : q;
  TestBed.configureTestingModule({
    imports: [Catalogo],
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: { queryParamMap: of(convertToParamMap(params)) },
      },
      {
        provide: ArticulosService,
        useValue: {
          buscar,
          marcas: () => marcas,
          categorias: () => of([{ id: 4, nombre: 'Parlantes' }]),
        },
      },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(Catalogo);
  fixture.detectChanges();
  return { el: fixture.nativeElement as HTMLElement, buscar, navigate };
}

describe('Catalogo', () => {
  it('R02: envía a la API el texto de ?q= y lista los resultados', () => {
    const { el, buscar } = crear('galaxy', of([ARTICULO]));
    expect(buscar).toHaveBeenCalledWith({ q: 'galaxy' });
    expect(el.querySelectorAll('app-tarjeta-articulo').length).toBe(1);
    expect(el.querySelector('.conteo')?.textContent).toContain('Mostrando 1 artículo');
  });

  it('R02: sin coincidencias muestra "Sin resultados"', () => {
    const { el } = crear('zzz', of([]));
    expect(el.querySelector('.aviso')?.textContent?.trim()).toBe('Sin resultados');
  });

  it('muestra un aviso si la API falla', () => {
    const { el } = crear(
      '',
      throwError(() => new Error('sin conexión')),
    );
    expect(el.querySelector('.aviso.error')).not.toBeNull();
  });

  it('R03: envía a la API los filtros de la URL', () => {
    const { buscar } = crear({ q: 'jbl', marca_id: '1', precio_max: '2000000' }, of([ARTICULO]));
    expect(buscar).toHaveBeenCalledWith({ q: 'jbl', marca_id: 1, precio_max: 2000000 });
  });

  it('R03: ignora filtros de la URL que no son números', () => {
    const { buscar } = crear({ marca_id: 'abc' }, of([ARTICULO]));
    expect(buscar).toHaveBeenCalledWith({});
  });

  it('R03: muestra el panel con las marcas y categorías de la API', () => {
    const { el } = crear('', of([ARTICULO]));
    const opciones = [...el.querySelectorAll('app-panel-filtros option')].map((o) =>
      o.textContent?.trim(),
    );
    expect(opciones).toContain('Samsung');
    expect(opciones).toContain('Parlantes');
  });

  it('R03: al aplicar pone los filtros en la URL y conserva la búsqueda', () => {
    const { el, navigate } = crear('jbl', of([ARTICULO]));
    const marca = el.querySelector('select[name="marca"]') as HTMLSelectElement;
    marca.value = '1';
    marca.dispatchEvent(new Event('change'));
    (el.querySelector('button.aplicar') as HTMLButtonElement).click();
    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: {
        q: 'jbl',
        marca_id: 1,
        categoria_id: null,
        precio_min: null,
        precio_max: null,
      },
    });
  });

  it('R03: "Limpiar filtros" quita los filtros y conserva la búsqueda (D03 #79)', () => {
    const { el, navigate } = crear({ q: 'jbl', marca_id: '1' }, of([ARTICULO]));
    (el.querySelector('button.limpiar') as HTMLButtonElement).click();
    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: { q: 'jbl' },
    });
  });

  it('R03: "Limpiar filtros" sin búsqueda vuelve al catálogo completo', () => {
    const { el, navigate } = crear({ marca_id: '1' }, of([ARTICULO]));
    (el.querySelector('button.limpiar') as HTMLButtonElement).click();
    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: { q: null },
    });
  });

  it('avisa si no cargan las marcas o categorías (D02 #78)', () => {
    const { el } = crear(
      '',
      of([ARTICULO]),
      throwError(() => new Error('sin conexión')),
    );
    expect(el.querySelector('.aviso-filtros')?.textContent).toContain('No se pudieron cargar');
    expect(el.querySelectorAll('app-tarjeta-articulo').length).toBe(1);
  });

  it('no muestra el aviso de filtros si cargan bien', () => {
    const { el } = crear('', of([ARTICULO]));
    expect(el.querySelector('.aviso-filtros')).toBeNull();
  });
});
