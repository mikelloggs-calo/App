import { describe, expect, it } from 'vitest';
import { claveEleccion, listaCompra, opcionPorDefecto, type OpcionProducto, type Precios } from '../../lib/compra.ts';
import {
  agruparPorSeccion,
  alternativaFuera,
  cadenaActiva,
  comparativa,
  detalleProducto,
  fechaPrecios,
  idExtra,
  nuevaCompra,
  quitarExtrasMarcados,
  resumenSemana,
  textoEnvase,
  textoEnvases,
} from './calculos.ts';

const op = (nombre: string, precio: number, eurKg: number, g: number | null): OpcionProducto => ({
  nombre, marca: null, precio, eurKg, g, url: `https://tienda/${nombre}`, foto: null,
});

const precios: Precios = {
  generado: '',
  fuente: { nombre: 'Fuente', url: 'https://fuente', actualizado: '2026-12-04T14:34:50+00:00' },
  cadenas: [
    { id: 'a', nombre: 'A', productos: 1, fresco: true },
    { id: 'b', nombre: 'B', productos: 1, fresco: true },
  ],
  ingredientes: {
    arroz: { a: [op('Arroz A', 1, 1, 1000), op('Arroz caro A', 2, 2, 1000)], b: [op('Arroz B', 0.9, 0.9, 1000)] },
    pollo: { a: [op('Pollo A', 5, 10, 500)] },
    leche: { b: [op('Leche B', 0.83, 0.83, 1000)] },
    aguacate: { a: [op('Aguacate granel', 5.49, 5.49, null)] },
  },
};
const necesidades = { arroz: 1200, pollo: 450, leche: 1500 };

describe('lista de la compra', () => {
  it('elección de producto por cadena', () => {
    const elecciones = { [claveEleccion('a', 'arroz')]: 1 };
    expect(listaCompra(precios, 'a', necesidades, elecciones).find((l) => l.id === 'arroz')?.producto?.nombre).toBe('Arroz caro A');
    // En la otra cadena no afecta
    expect(listaCompra(precios, 'b', necesidades, elecciones).find((l) => l.id === 'arroz')?.producto?.nombre).toBe('Arroz B');
  });
  it('agrupa por secciones en orden de recorrido', () => {
    const grupos = agruparPorSeccion(listaCompra(precios, 'a', necesidades));
    expect(grupos.map((g) => g.seccion)).toEqual(['Carne y pescado', 'Lácteos y huevos', 'Despensa']);
  });
  it('total y pendiente sin contar lo marcado ni lo que no tiene precio', () => {
    const lineas = listaCompra(precios, 'a', necesidades);
    const r = resumenSemana(lineas, { pollo: true });
    expect(r.total).toBeCloseTo(2 + 5);
    expect(r.pendiente).toBeCloseTo(2);
    expect(r.sinPrecio).toEqual(['Leche semidesnatada']);
    expect(r.comprados).toBe(1);
    expect(r.productos).toBe(3);
  });
  it('dice dónde está más barato lo que falta', () => {
    const leche = listaCompra(precios, 'a', necesidades).find((l) => l.id === 'leche')!;
    expect(alternativaFuera(precios, leche, 'a')).toMatchObject({ cadena: 'b', nombre: 'B' });
    expect(alternativaFuera(precios, leche, 'a')?.linea.coste).toBeCloseTo(1.66);
  });
  it('si la cadena guardada ya no existe, usa la primera', () => {
    expect(cadenaActiva(precios, 'z')).toBe('a');
    expect(cadenaActiva(precios, 'b')).toBe('b');
    expect(cadenaActiva(null, 'z')).toBe('z');
  });
});

describe('producto por defecto', () => {
  it('el más barato para la cantidad, no siempre el más barato por kilo', () => {
    const p: Precios = {
      ...precios,
      ingredientes: { aguacate: { a: [op('Malla', 3.87, 5.3, 730), op('Suelto', 1.12, 5.6, 200)] } },
    };
    expect(opcionPorDefecto(p, 'a', 'aguacate', 140)).toBe(1);
    expect(listaCompra(p, 'a', { aguacate: 140 })[0]).toMatchObject({ envases: 1, coste: 1.12 });
    // Para 700 g ya compensa la malla
    expect(opcionPorDefecto(p, 'a', 'aguacate', 700)).toBe(0);
    // Si eliges uno, se respeta
    expect(listaCompra(p, 'a', { aguacate: 140 }, { [claveEleccion('a', 'aguacate')]: 0 })[0].coste).toBe(3.87);
  });
});

describe('comparativa y cesta óptima', () => {
  it('compara con la misma cesta que tiene la cadena elegida', () => {
    const c = comparativa(precios, 'a', necesidades);
    expect(c.cadenas.find((x) => x.id === 'a')).toMatchObject({ encontrados: 2, faltan: ['Leche semidesnatada'] });
    // Óptima: arroz en B (1,80) + pollo en A (5) + leche en B (1,66)
    expect(c.optima.total).toBeCloseTo(1.8 + 5 + 1.66);
    // Ahorro solo en arroz y pollo (lo que tiene A): 7 − 6,80
    expect(c.ahorro?.importe).toBeCloseTo(0.2);
    expect(c.ahorro?.productos).toBe(2);
  });
});

describe('textos', () => {
  it('envases y precios', () => {
    expect(textoEnvase(560)).toBe('560 g');
    expect(textoEnvase(1500)).toBe('1,5 kg');
    expect(textoEnvase(1000, true)).toBe('1 L');
    expect(detalleProducto(op('Leche', 0.83, 0.83, 1000), 'leche')).toBe('1 L · 0,83 € · 0,83 €/L');
    expect(detalleProducto(op('Aguacate', 5.49, 5.49, null), 'aguacate')).toBe('A granel · 5,49 €/kg');
    const [pollo] = listaCompra(precios, 'a', { pollo: 1100 });
    expect(textoEnvases(pollo)).toBe('3 unidades × 5,00 €');
    const [aguacate] = listaCompra(precios, 'a', { aguacate: 400 });
    expect(aguacate.coste).toBeCloseTo(2.196);
    expect(textoEnvases(aguacate)).toBe('Al peso: 400 g × 5,49 €/kg');
  });
});

describe('fecha de los precios', () => {
  it('formatea la fecha y tolera textos que no son fecha', () => {
    expect(fechaPrecios('2026-12-04T14:34:50+00:00', false)).toBe('4 de diciembre de 2026');
    expect(fechaPrecios('ayer')).toBe('ayer');
  });
});

describe('extras y nueva compra', () => {
  const estado = {
    marcados: { pollo: true, 'extra-1': true, 'extra-2': false },
    extras: [{ id: 'extra-1', nombre: 'Papel' }, { id: 'extra-2', nombre: 'Sal' }],
  };
  it('quitar marcados borra solo los extras marcados', () => {
    const r = quitarExtrasMarcados(estado);
    expect(r.extras.map((x) => x.nombre)).toEqual(['Sal']);
    expect(r.marcados).toEqual({ pollo: true, 'extra-2': false });
  });
  it('nueva compra desmarca todo y conserva lo pendiente', () => {
    expect(nuevaCompra(estado)).toEqual({ marcados: {}, extras: [{ id: 'extra-2', nombre: 'Sal' }] });
  });
  it('ids de extras únicos y sin chocar con ingredientes', () => {
    expect(idExtra(1, 0.1)).toMatch(/^extra-/);
    expect(idExtra(1, 0.1)).not.toBe(idExtra(1, 0.2));
  });
});
