import { registerLocaleData } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { HttpErrorResponse } from '@angular/common/http';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { ArticuloDetalle } from '../../core/models/articulo';
import { CARRITO_VACIO, CarritoCompleto } from '../../core/models/carrito';
import { ArticulosService } from '../../core/services/articulos';
import { CarritoService } from '../../core/services/carrito';
import { SesionService } from '../../core/services/sesion';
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

interface Opciones {
  id?: string;
  conSesion?: boolean;
  respuestaCarrito?: Observable<CarritoCompleto>;
}

function montar(respuesta: Observable<ArticuloDetalle>, opciones: Opciones | string = {}) {
  const {
    id = '7',
    conSesion = true,
    respuestaCarrito = of(CARRITO_VACIO),
  } = typeof opciones === 'string' ? { id: opciones } : opciones;
  const obtener = vi.fn(() => respuesta);
  const agregar = vi.fn(() => respuestaCarrito);
  TestBed.configureTestingModule({
    imports: [DetalleArticulo],
    providers: [
      provideRouter([]),
      { provide: LOCALE_ID, useValue: 'es-CO' },
      { provide: ArticulosService, useValue: { obtener } },
      { provide: CarritoService, useValue: { agregar } },
      { provide: SesionService, useValue: { iniciada: () => conSesion } },
    ],
  });
  const fixture = TestBed.createComponent(DetalleArticulo);
  fixture.componentRef.setInput('id', id);
  return { fixture, obtener, agregar };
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

  describe('T47 · R05: agregar al carrito', () => {
    const boton = (el: HTMLElement) => el.querySelector('button.agregar') as HTMLButtonElement;
    const campo = (el: HTMLElement) => el.querySelector('#cantidad') as HTMLInputElement;

    async function escribir(fixture: ReturnType<typeof montar>['fixture'], valor: string) {
      const el = fixture.nativeElement as HTMLElement;
      campo(el).value = valor;
      campo(el).dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    it('arranca en 1 y el − no baja de 1', async () => {
      const el = await crear(of(ARTICULO));
      expect(campo(el).value).toBe('1');
      expect(
        (el.querySelector('[aria-label="Quitar una unidad"]') as HTMLButtonElement).disabled,
      ).toBe(true);
    });

    it('el + no pasa del stock', async () => {
      const { fixture } = montar(of({ ...ARTICULO, stock: 2 }));
      const el = await estabilizar(fixture);
      const mas = el.querySelector('[aria-label="Agregar una unidad"]') as HTMLButtonElement;
      mas.click();
      fixture.detectChanges();
      expect(campo(el).value).toBe('2');
      expect(mas.disabled).toBe(true);
    });

    it('con sesión agrega la cantidad elegida y confirma', async () => {
      const { fixture, agregar } = montar(of(ARTICULO));
      const el = await estabilizar(fixture);
      await escribir(fixture, '3');
      boton(el).click();
      fixture.detectChanges();
      expect(agregar).toHaveBeenCalledWith(7, 3);
      expect(el.querySelector('.aviso-compra')?.textContent).toContain('3 unidades agregadas');
      expect(el.querySelector('.aviso-compra a')?.getAttribute('href')).toBe('/carrito');
    });

    it('si la cantidad supera el stock avisa y no agrega nada', async () => {
      const { fixture, agregar } = montar(of(ARTICULO));
      const el = await estabilizar(fixture);
      await escribir(fixture, '9');
      boton(el).click();
      fixture.detectChanges();
      expect(agregar).not.toHaveBeenCalled();
      expect(el.querySelector('.aviso-compra')?.textContent).toContain(
        'Solo hay 5 unidades disponibles',
      );
    });

    it('con cantidad 0 avisa que el mínimo es 1', async () => {
      const { fixture, agregar } = montar(of(ARTICULO));
      const el = await estabilizar(fixture);
      await escribir(fixture, '0');
      boton(el).click();
      fixture.detectChanges();
      expect(agregar).not.toHaveBeenCalled();
      expect(el.querySelector('.aviso-compra')?.textContent).toContain('mínima es 1');
    });

    it('muestra el aviso de la API cuando lo del carrito más lo nuevo supera el stock (409)', async () => {
      const rechazo = new HttpErrorResponse({
        status: 409,
        error: {
          error: { codigo: 'STOCK_INSUFICIENTE', mensaje: 'Solo hay 5 unidades disponibles' },
        },
      });
      const { fixture } = montar(of(ARTICULO), { respuestaCarrito: throwError(() => rechazo) });
      const el = await estabilizar(fixture);
      boton(el).click();
      fixture.detectChanges();
      expect(el.querySelector('.aviso-compra')?.textContent).toContain('Solo hay 5 unidades');
      expect(el.querySelector('.aviso-compra')?.classList).not.toContain('exito');
    });

    it('sin sesión envía a iniciar sesión y regresa a este artículo', async () => {
      const { fixture, agregar } = montar(of(ARTICULO), { conSesion: false });
      const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const el = await estabilizar(fixture);
      boton(el).click();
      expect(agregar).not.toHaveBeenCalled();
      expect(navegar).toHaveBeenCalledWith(['/iniciar-sesion'], {
        queryParams: { volver: '/articulo/7' },
      });
    });

    it('agotado: sin selector y el botón deshabilitado', async () => {
      const el = await crear(of({ ...ARTICULO, stock: 0, agotado: true }));
      expect(campo(el)).toBeNull();
      expect(boton(el).disabled).toBe(true);
      expect(boton(el).textContent).toContain('Agotado');
    });
  });
});
