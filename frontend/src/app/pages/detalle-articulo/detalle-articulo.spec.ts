import { registerLocaleData } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { HttpErrorResponse } from '@angular/common/http';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { ArticuloDetalle } from '../../core/models/articulo';
import { ArticulosService } from '../../core/services/articulos';
import { DetalleArticulo } from './detalle-articulo';

registerLocaleData(localeEsCo);

const ARTICULO: ArticuloDetalle = {
  id: 7,
  nombre: 'JBL Flip 7',
  descripcion: 'Parlante portátil resistente al agua con 14 horas de batería.',
  precio: 1499000,
  stock: 5,
  imagen_url: 'https://example.com/jbl.jpg',
  categoria_id: 4,
  categoria: 'Parlantes',
  marca_id: 3,
  marca: 'JBL',
  agotado: false,
  caracteristicas: [
    { nombre: 'Batería', valor: '14 horas' },
    { nombre: 'Conexión', valor: 'Bluetooth 5.4' },
  ],
};

function montar(respuesta: Observable<ArticuloDetalle>, id = '7') {
  const obtener = vi.fn(() => respuesta);
  TestBed.configureTestingModule({
    imports: [DetalleArticulo],
    providers: [
      provideRouter([]),
      { provide: LOCALE_ID, useValue: 'es-CO' },
      { provide: ArticulosService, useValue: { obtener } },
    ],
  });
  const fixture = TestBed.createComponent(DetalleArticulo);
  fixture.componentRef.setInput('id', id);
  return { fixture, obtener };
}

async function estabilizar(fixture: ReturnType<typeof montar>['fixture']): Promise<HTMLElement> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

async function crear(respuesta: Observable<ArticuloDetalle>): Promise<HTMLElement> {
  return estabilizar(montar(respuesta).fixture);
}

describe('DetalleArticulo', () => {
  it('R04: muestra imagen, precio, stock, descripción completa y características', async () => {
    const el = await crear(of(ARTICULO));
    expect(el.querySelector('.nombre')?.textContent).toContain('JBL Flip 7');
    expect(el.querySelector('img')?.getAttribute('alt')).toBe('JBL Flip 7');
    expect(el.querySelector('.precio')?.textContent?.replace(/\s/g, '')).toBe('$1.499.000');
    expect(el.querySelector('.stock')?.textContent).toContain('Stock disponible: 5');
    expect(el.querySelector('.descripcion')?.textContent).toContain('14 horas de batería');
    expect(el.querySelectorAll('.caracteristicas .fila').length).toBe(2);
  });

  it('R04: tiene un botón para cerrar la vista ampliada', async () => {
    const el = await crear(of(ARTICULO));
    expect(el.querySelector('button.cerrar')?.textContent).toContain('Cerrar');
  });

  it('R04: con stock 0 muestra "Agotado"', async () => {
    const el = await crear(of({ ...ARTICULO, stock: 0, agotado: true }));
    expect(el.querySelector('.stock')?.textContent).toContain('Agotado');
  });

  it('muestra un aviso si el artículo no existe (404)', async () => {
    const el = await crear(throwError(() => new HttpErrorResponse({ status: 404 })));
    expect(el.querySelector('.aviso')?.textContent).toContain('no existe');
  });

  it('con un id que no es numérico muestra "no existe" sin llamar a la API', async () => {
    const { fixture, obtener } = montar(of(ARTICULO), 'abc');
    const el = await estabilizar(fixture);
    expect(obtener).not.toHaveBeenCalled();
    expect(el.querySelector('.aviso')?.textContent).toContain('no existe');
  });

  it('al cambiar de artículo vuelve a intentar cargar la imagen', async () => {
    const { fixture } = montar(of(ARTICULO));
    let el = await estabilizar(fixture);
    el.querySelector('img')?.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(el.querySelector('.sin-imagen')).not.toBeNull();

    fixture.componentRef.setInput('id', '8');
    el = await estabilizar(fixture);
    expect(el.querySelector('.sin-imagen')).toBeNull();
    expect(el.querySelector('img')).not.toBeNull();
  });

  it('el botón Cerrar vuelve a la página anterior', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(2);
    const el = await crear(of(ARTICULO));
    (el.querySelector('button.cerrar') as HTMLButtonElement).click();
    expect(back).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });

  it('la tecla Escape cierra la vista ampliada', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(2);
    await crear(of(ARTICULO));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(back).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
});
