import { TestBed } from '@angular/core/testing';
import { FiltrosPanel, PanelFiltros } from './panel-filtros';

function crear(filtros: FiltrosPanel = {}) {
  TestBed.configureTestingModule({ imports: [PanelFiltros] });
  const fixture = TestBed.createComponent(PanelFiltros);
  fixture.componentRef.setInput('filtros', filtros);
  fixture.componentRef.setInput('marcas', [
    { id: 1, nombre: 'Samsung' },
    { id: 3, nombre: 'JBL' },
  ]);
  fixture.componentRef.setInput('categorias', [{ id: 4, nombre: 'Parlantes' }]);
  const aplicar = vi.fn();
  const limpiar = vi.fn();
  fixture.componentInstance.aplicar.subscribe(aplicar);
  fixture.componentInstance.limpiar.subscribe(limpiar);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;

  const escribir = (nombre: string, valor: string) => {
    const campo = el.querySelector(`[name="${nombre}"]`) as HTMLInputElement | HTMLSelectElement;
    campo.value = valor;
    campo.dispatchEvent(new Event(campo instanceof HTMLSelectElement ? 'change' : 'input'));
    fixture.detectChanges();
  };
  const aplicarFiltros = () => {
    (el.querySelector('button.aplicar') as HTMLButtonElement).click();
    fixture.detectChanges();
  };

  return { fixture, el, aplicar, limpiar, escribir, aplicarFiltros };
}

describe('PanelFiltros', () => {
  it('R03: filtra por marca y rango de precio', () => {
    const { aplicar, escribir, aplicarFiltros } = crear();
    escribir('marca', '3');
    escribir('precio-min', '500000');
    escribir('precio-max', '2000000');
    aplicarFiltros();
    expect(aplicar).toHaveBeenCalledWith({
      marca_id: 3,
      categoria_id: undefined,
      precio_min: 500000,
      precio_max: 2000000,
    });
  });

  it('no aplica si el precio mínimo es mayor que el máximo', () => {
    const { el, aplicar, escribir, aplicarFiltros } = crear();
    escribir('precio-min', '3000000');
    escribir('precio-max', '1000000');
    aplicarFiltros();
    expect(aplicar).not.toHaveBeenCalled();
    expect(el.querySelector('.error')?.textContent).toContain('no puede ser mayor');
  });

  it('no aplica si un precio no es un número entero', () => {
    const { el, aplicar, escribir, aplicarFiltros } = crear();
    escribir('precio-max', '1.500.000');
    aplicarFiltros();
    expect(aplicar).not.toHaveBeenCalled();
    expect(el.querySelector('.error')).not.toBeNull();
  });

  it('R03: "Limpiar filtros" vacía el formulario y avisa', () => {
    const { fixture, el, limpiar } = crear({ marca_id: 1, precio_max: 900000 });
    (el.querySelector('button.limpiar') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(limpiar).toHaveBeenCalledTimes(1);
    expect((el.querySelector('[name="precio-max"]') as HTMLInputElement).value).toBe('');
  });

  it('arranca con los filtros que ya están en la URL', () => {
    const { el } = crear({ marca_id: 3, precio_min: 100000 });
    expect((el.querySelector('[name="marca"]') as HTMLSelectElement).value).toBe('3');
    expect((el.querySelector('[name="precio-min"]') as HTMLInputElement).value).toBe('100000');
  });
});
