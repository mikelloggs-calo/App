import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { claveEleccion, listaCompra, opcionPorDefecto, type OpcionProducto, type Precios } from '../../lib/compra.ts';
import {
  agruparPorSeccion,
  alternativaFuera,
  cadenaActiva,
  comparativa,
  detalleProducto,
  fechaPrecios,
  hayComparativa,
  idExtra,
  marcadosAlFinal,
  progresoCarro,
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

describe('lista al marcar', () => {
  const l = (id: string) => ({ id });
  it('pasa los marcados al final sin cambiar el orden de cada grupo', () => {
    const lineas = [l('a'), l('b'), l('c'), l('d')];
    expect(marcadosAlFinal(lineas, { b: true, a: true }).map((x) => x.id)).toEqual(['c', 'd', 'a', 'b']);
  });
  it('devuelve el mismo array si no hay nada que mover', () => {
    const lineas = [l('a'), l('b')];
    expect(marcadosAlFinal(lineas, {})).toBe(lineas);
    expect(marcadosAlFinal(lineas, { a: true, b: true })).toBe(lineas);
    expect(marcadosAlFinal(lineas, { b: true })).toBe(lineas);
  });
  it('progreso del carro entre 0 y 1', () => {
    expect(progresoCarro({ comprados: 0, productos: 0 })).toBe(0);
    expect(progresoCarro({ comprados: 3, productos: 4 })).toBe(0.75);
    expect(progresoCarro({ comprados: 5, productos: 4 })).toBe(1);
  });
  it('cuenta lo marcado aunque no tenga precio', () => {
    const r = resumenSemana(listaCompra(precios, 'a', necesidades), { leche: true });
    expect(r.comprados).toBe(1);
    expect(r.pendiente).toBeCloseTo(r.total);
    expect(r.conPrecio).toBe(2);
  });
  it('sin precios: todo pendiente y sin importes', () => {
    const r = resumenSemana(listaCompra(null, 'a', necesidades), {});
    expect(r).toMatchObject({ total: 0, pendiente: 0, conPrecio: 0, productos: 3 });
    expect(r.sinPrecio).toHaveLength(3);
  });
});

describe('supermercados activos', () => {
  it('solo hay comparativa con dos o más cadenas', () => {
    expect(hayComparativa(null)).toBe(false);
    expect(hayComparativa({ ...precios, cadenas: precios.cadenas.slice(0, 1) })).toBe(false);
    expect(hayComparativa(precios)).toBe(true);
  });
  it('con una sola cadena, la lista y el resumen funcionan', () => {
    const solo: Precios = { ...precios, cadenas: precios.cadenas.slice(0, 1) };
    const lineas = listaCompra(solo, cadenaActiva(solo, 'b'), necesidades);
    expect(lineas.find((x) => x.id === 'arroz')?.producto?.nombre).toBe('Arroz A');
    const leche = lineas.find((x) => x.id === 'leche')!;
    expect(alternativaFuera(solo, leche, 'a')).toBeNull();
  });
});

describe('seguridad del marcado', () => {
  const fuente = readFileSync(new URL('CompraPantalla.tsx', import.meta.url), 'utf8');
  it('los enlaces externos no pasan referer ni acceso a la ventana', () => {
    const blancos = fuente.match(/target="_blank"[^>]*>/g) ?? [];
    expect(blancos.length).toBeGreaterThan(0);
    for (const a of blancos) expect(a).toContain('rel="noopener noreferrer"');
  });
  it('las fotos externas son perezosas, asíncronas y sin referer', () => {
    const imgs = fuente.match(/<img[\s\S]*?\/>/g) ?? [];
    expect(imgs.length).toBeGreaterThan(0);
    for (const i of imgs) {
      expect(i).toContain('loading="lazy"');
      expect(i).toContain('decoding="async"');
      expect(i).toContain('referrerPolicy="no-referrer"');
      expect(i).toContain('onError');
    }
  });
  it('sin calorías ni lenguaje de dieta', () => {
    expect(fuente).not.toMatch(/kcal|calor[ií]|prote[ií]n|macro|light|dieta|quemar|culpa/i);
  });
});
