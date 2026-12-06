import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { CARRITO_VACIO, CarritoCompleto } from '../../core/models/carrito';
import { CarritoService } from '../../core/services/carrito';
import { Carrito } from './carrito';

registerLocaleData(localeEsCo);

/** El ejemplo del criterio de aceptación de R06: 2 × $50.000 + 1 × $30.000. */
const CARRITO: CarritoCompleto = {
  items: [
    {
      articulo_id: 1,
      nombre: 'Galaxy A55',
      imagen_url: 'img/galaxy-a55.jpg',
      cantidad: 2,
      precio_unitario: 50000,
      subtotal: 100000,
      stock: 10,
    },
    {
      articulo_id: 4,
      nombre: 'Audífonos X',
      imagen_url: 'img/audifonos-x.jpg',
      cantidad: 1,
      precio_unitario: 30000,
      subtotal: 30000,
      stock: 3,
    },
  ],
  total_articulos: 3,
  total_pagar: 130000,
};

/** El mismo carrito con 3 Galaxy: lo que respondería la API tras cambiar la cantidad. */
const RECALCULADO: CarritoCompleto = {
  items: [{ ...CARRITO.items[0], cantidad: 3, subtotal: 150000 }, CARRITO.items[1]],
  total_articulos: 4,
  total_pagar: 180000,
};

function crear(inicial: Observable<CarritoCompleto>) {
  const servicio = {
    obtener: vi.fn(() => inicial),
    cambiarCantidad: vi.fn(() => of(RECALCULADO)),
    eliminar: vi.fn(() =>
      of({ ...CARRITO, items: [CARRITO.items[0]], total_articulos: 2, total_pagar: 100000 }),
    ),
  };
  TestBed.configureTestingModule({
    imports: [Carrito],
    providers: [
      provideRouter([]),
      { provide: LOCALE_ID, useValue: 'es-CO' },
      { provide: CarritoService, useValue: servicio },
    ],
  });
  const fixture = TestBed.createComponent(Carrito);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const texto = (selector: string) =>
    el.querySelector(selector)?.textContent?.replace(/\s/g, '') ?? '';
  const filas = () => [...el.querySelectorAll('.item')] as HTMLElement[];
  return { fixture, el, servicio, texto, filas };
}

describe('Carrito', () => {
  it('R06: muestra cantidad, precio unitario y subtotal de cada artículo', () => {
    const { filas } = crear(of(CARRITO));
    expect(filas().length).toBe(2);
    const primera = filas()[0];
    expect((primera.querySelector('.cantidad input') as HTMLInputElement).value).toBe('2');
    expect(primera.querySelector('.unitario')?.textContent?.replace(/\s/g, '')).toContain(
      '$50.000',
    );
    expect(primera.querySelector('.subtotal')?.textContent?.replace(/\s/g, '')).toBe('$100.000');
  });

  it('R06: muestra el total de artículos y el total a pagar (3 artículos, $130.000)', () => {
    const { texto } = crear(of(CARRITO));
    expect(texto('.total-articulos')).toBe('3');
    expect(texto('.total-pagar')).toBe('$130.000');
  });

  it('R06: al cambiar una cantidad pide el carrito recalculado y lo vuelve a dibujar', () => {
    const { fixture, servicio, texto, filas } = crear(of(CARRITO));
    (filas()[0].querySelector('button.mas') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(servicio.cambiarCantidad).toHaveBeenCalledWith(1, 3);
    expect(texto('.total-articulos')).toBe('4');
    expect(texto('.total-pagar')).toBe('$180.000');
  });

  it('R06: al eliminar un artículo el total se recalcula', () => {
    const { fixture, servicio, texto, filas } = crear(of(CARRITO));
    (filas()[1].querySelector('button.eliminar') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(servicio.eliminar).toHaveBeenCalledWith(4);
    expect(filas().length).toBe(1);
    expect(texto('.total-pagar')).toBe('$100.000');
  });

  it('R06: vacío muestra "Tu carrito está vacío"', () => {
    const { el } = crear(of(CARRITO_VACIO));
    expect(el.querySelector('.vacio')?.textContent).toContain('Tu carrito está vacío');
    expect(el.querySelector('.resumen')).toBeNull();
  });

  it('no deja bajar de 1 ni pasar del stock con los botones', () => {
    const { filas } = crear(
      of({ ...CARRITO, items: [{ ...CARRITO.items[1], cantidad: 1, stock: 1 }] }),
    );
    const fila = filas()[0];
    expect((fila.querySelector('button.menos') as HTMLButtonElement).disabled).toBe(true);
    expect((fila.querySelector('button.mas') as HTMLButtonElement).disabled).toBe(true);
  });

  it('si escribe más unidades que el stock avisa y no llama a la API', () => {
    const { fixture, servicio, filas } = crear(of(CARRITO));
    const campo = filas()[1].querySelector('.cantidad input') as HTMLInputElement;
    campo.value = '9';
    campo.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(servicio.cambiarCantidad).not.toHaveBeenCalled();
    expect(filas()[1].querySelector('.aviso-item')?.textContent).toContain('Solo hay 3 unidades');
    expect(campo.value).toBe('1');
  });

  it('muestra el mensaje de la API si responde STOCK_INSUFICIENTE', () => {
    const { fixture, servicio, filas } = crear(of(CARRITO));
    servicio.cambiarCantidad.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: {
              error: { codigo: 'STOCK_INSUFICIENTE', mensaje: 'Solo hay 2 unidades disponibles' },
            },
          }),
      ),
    );
    (filas()[0].querySelector('button.mas') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(filas()[0].querySelector('.aviso-item')?.textContent).toContain('Solo hay 2 unidades');
  });

  it('si la API falla al cargar muestra un aviso con "Reintentar"', () => {
    const { el } = crear(throwError(() => new Error('sin conexión')));
    expect(el.querySelector('.aviso-general.error')?.textContent).toContain('No se pudo cargar');
    expect(el.querySelector('.aviso-general button')?.textContent).toContain('Reintentar');
  });

  it('si la API rechaza una cantidad escrita, el campo vuelve a la cantidad real (D02 #81)', () => {
    const { fixture, servicio, texto, filas } = crear(of(CARRITO));
    servicio.cambiarCantidad.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: {
              error: { codigo: 'STOCK_INSUFICIENTE', mensaje: 'Solo hay 4 unidades disponibles' },
            },
          }),
      ),
    );
    const campo = filas()[0].querySelector('.cantidad input') as HTMLInputElement;
    campo.value = '7';
    campo.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(servicio.cambiarCantidad).toHaveBeenCalledWith(1, 7);
    expect(campo.value).toBe('2');
    expect(filas()[0].querySelector('.aviso-item')?.textContent).toContain('Solo hay 4 unidades');
    expect(texto('.total-pagar')).toBe('$130.000');
  });
});
