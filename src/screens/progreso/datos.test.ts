import { describe, expect, it } from 'vitest';
import type { Precios } from '../../lib/compra.ts';
import type { Sesion } from '../../lib/entreno.ts';
import {
  calendarioDias, clavesRecord, comparativaCompra, comparativaMeses, conSigno, ejerciciosPorFrecuencia, escala,
  etiquetasVisibles, haceTiempo, horas, masMejorados, musculosEnRango, posicionesX, rachaSemanas, rangoPeriodo,
  recordsPersonales, resumenPeriodo, serieEjercicio, textoVariacion, variacion, volumenPorTramo,
} from './datos.ts';

const dia = (y: number, m: number, d: number, h = 18) => new Date(y, m - 1, d, h).getTime();
const sesion = (inicio: number, ejercicios: Sesion['ejercicios']): Sesion => ({
  id: String(inicio), nombre: 'Prueba', rutinaId: null, inicio, ejercicios,
});
const hecha = (kg: number | null, reps: number) => ({ kg, reps, hecha: true });

// Sábado 5 de diciembre de 2026; la semana empieza el lunes 30 de noviembre.
const HOY = new Date(2026, 11, 5, 12);
const HISTORIAL: Sesion[] = [
  sesion(dia(2026, 11, 24), [{ id: 'press-banca', series: [hecha(80, 5), hecha(80, 5)] }]),
  sesion(dia(2026, 11, 26), [
    { id: 'sentadilla', series: [hecha(100, 5)] },
    { id: 'dominadas', series: [hecha(0, 8), hecha(0, 10)] },
  ]),
  sesion(dia(2026, 12, 1), [
    { id: 'press-banca', series: [hecha(85, 5), { kg: 90, reps: 5, hecha: false }] },
    { id: 'dominadas', series: [hecha(0, 12)] },
  ]),
  sesion(dia(2026, 12, 3), [{ id: 'press-banca', series: [hecha(85, 6)] }]),
];

describe('progreso: datos', () => {
  it('ordena los ejercicios por frecuencia', () => {
    expect(ejerciciosPorFrecuencia(HISTORIAL).map((e) => [e.id, e.veces])).toEqual([
      ['press-banca', 3],
      ['dominadas', 2],
      ['sentadilla', 1],
    ]);
    expect(ejerciciosPorFrecuencia(HISTORIAL)[0].nombre).toBe('Press de banca');
  });

  it('escala con valores redondos que contienen los datos', () => {
    const e = escala([93.3, 99.2, 102]);
    expect(e.min).toBeLessThanOrEqual(93.3);
    expect(e.max).toBeGreaterThanOrEqual(102);
    expect(e.guias[0]).toBe(e.min);
    expect(e.guias[e.guias.length - 1]).toBe(e.max);
    expect(e.pos(e.min)).toBe(0);
    expect(e.pos(e.max)).toBe(1);
    const b = escala([0, 3200, 12450], { desdeCero: true, guias: 3 });
    expect(b.guias).toEqual([0, 5000, 10000, 15000]);
    // Un solo valor: no divide entre cero
    const u = escala([100]);
    expect(u.max).toBeGreaterThan(u.min);
    expect(Number.isFinite(u.pos(100))).toBe(true);
  });

  it('posiciona por tiempo y reparte si coinciden', () => {
    expect(posicionesX([10])).toEqual([0.5]);
    expect(posicionesX([0, 25, 100])).toEqual([0, 0.25, 1]);
    expect(posicionesX([5, 5, 5])).toEqual([0, 0.5, 1]);
  });

  it('elige etiquetas del eje X sin solaparse', () => {
    const pos = Array.from({ length: 10 }, (_, i) => i / 9);
    const idx = etiquetasVisibles(pos, 270, 50);
    expect(idx).toContain(9);
    expect(idx).toContain(0);
    for (let k = 1; k < idx.length; k++) expect((pos[idx[k]] - pos[idx[k - 1]]) * 270).toBeGreaterThanOrEqual(50);
    // Dos puntos casi juntos: solo la última
    expect(etiquetasVisibles([0.98, 1], 270, 50)).toEqual([1]);
    expect(etiquetasVisibles([], 270)).toEqual([]);
  });

  it('dice la fecha relativa en días naturales', () => {
    expect(haceTiempo(dia(2026, 12, 5, 8), HOY)).toBe('hoy');
    expect(haceTiempo(dia(2026, 12, 4, 23), HOY)).toBe('ayer');
    expect(haceTiempo(dia(2026, 12, 2), HOY)).toBe('hace 3 días');
    expect(haceTiempo(dia(2026, 11, 28), HOY)).toBe('hace 1 semana');
    expect(haceTiempo(dia(2026, 11, 15), HOY)).toBe('hace 2 semanas');
    expect(haceTiempo(dia(2026, 10, 20), HOY)).toBe('hace 1 mes');
    expect(haceTiempo(dia(2025, 11, 1), HOY)).toBe('hace 1 año');
  });

  it('récords: mejor 1RM y, en peso corporal, máximo de repeticiones', () => {
    const r = recordsPersonales(HISTORIAL);
    const banca = r.find((x) => x.id === 'press-banca')!;
    expect(banca).toMatchObject({ kg: 85, reps: 6, corporal: false, fecha: dia(2026, 12, 3) });
    const dom = r.find((x) => x.id === 'dominadas')!;
    expect(dom).toMatchObject({ reps: 12, corporal: true, fecha: dia(2026, 12, 1) });
    expect(r[0].fecha).toBeGreaterThanOrEqual(r[r.length - 1].fecha);
  });

  it('formatea con signo', () => {
    expect(conSigno(12.5)).toBe('+12,5');
    expect(conSigno(-3)).toBe('−3');
    expect(conSigno(0)).toBe('0');
  });

  it('calcula la ventana del periodo y la anterior', () => {
    const r = rangoPeriodo('4s', HISTORIAL, HOY);
    expect(new Date(r.actual.desde)).toEqual(new Date(2026, 10, 8));
    expect(new Date(r.actual.hasta)).toEqual(new Date(2026, 11, 6));
    expect(r.anterior!.hasta).toBe(r.actual.desde);
    expect(r.actual.hasta - r.actual.desde).toBe(r.anterior!.hasta - r.anterior!.desde);
    expect(new Date(rangoPeriodo('3m', HISTORIAL, HOY).actual.desde)).toEqual(new Date(2026, 8, 6));
    expect(new Date(rangoPeriodo('1a', HISTORIAL, HOY).actual.desde)).toEqual(new Date(2025, 11, 6));
    const todo = rangoPeriodo('todo', HISTORIAL, HOY);
    expect(new Date(todo.actual.desde)).toEqual(new Date(2026, 10, 24));
    expect(todo.anterior).toBeNull();
  });

  it('cuenta un récord cada vez que se supera la marca anterior (no la primera vez)', () => {
    const r = clavesRecord(HISTORIAL);
    // Banca: 80×5 (primera) → 85×5 (récord) → 85×6 (récord). Dominadas: 10 reps → 12 reps (récord).
    expect([...r].sort()).toEqual([
      `${dia(2026, 12, 1)}|dominadas`, `${dia(2026, 12, 1)}|press-banca`, `${dia(2026, 12, 3)}|press-banca`,
    ].sort());
  });

  it('resume el periodo frente al anterior', () => {
    const conFin = HISTORIAL.map((s) => ({ ...s, fin: s.inicio + 50 * 60_000 }));
    const r = resumenPeriodo(conFin, '4s', HOY);
    expect(r.actual).toEqual({ entrenos: 4, volumen: 800 + 500 + 425 + 510, series: 2 + 3 + 2 + 1, tiempo: 200 * 60_000, records: 3 });
    expect(r.anterior).toEqual({ entrenos: 0, volumen: 0, series: 0, tiempo: 0, records: 0 });
    expect(resumenPeriodo(conFin, 'todo', HOY).anterior).toBeNull();
    expect(resumenPeriodo([], '4s', HOY).actual.entrenos).toBe(0);
  });

  it('variación y su texto', () => {
    expect(variacion(12, 10)).toEqual({ diff: 2, pct: 0.2 });
    expect(variacion(3, 0)).toEqual({ diff: 3, pct: null });
    expect(variacion(3, null)).toBeNull();
    expect(textoVariacion(variacion(12, 10))).toBe('+20 %');
    expect(textoVariacion(variacion(5, 5))).toBe('Igual');
    expect(textoVariacion(variacion(3, 0))).toBe('+3');
    expect(textoVariacion(null)).toBeNull();
  });

  it('racha de semanas seguidas (la semana en curso no la rompe)', () => {
    expect(rachaSemanas(HISTORIAL, HOY)).toEqual({ actual: 2, mejor: 2 });
    // El lunes siguiente, sin entrenar aún esa semana, la racha sigue viva.
    expect(rachaSemanas(HISTORIAL, new Date(2026, 11, 7, 9)).actual).toBe(2);
    // Dos semanas después sin entrenar, se rompe; la mejor se conserva.
    expect(rachaSemanas(HISTORIAL, new Date(2026, 11, 16))).toEqual({ actual: 0, mejor: 2 });
    expect(rachaSemanas([], HOY)).toEqual({ actual: 0, mejor: 0 });
  });

  it('evolución de un ejercicio con peso: 1RM, mejor peso y récords', () => {
    const s = serieEjercicio(HISTORIAL, 'press-banca');
    expect(s.tipo).toBe('peso');
    expect(s.puntos.map((p) => [p.peso, p.repsPeso, p.record])).toEqual([[80, 5, false], [85, 5, true], [85, 6, true]]);
    expect(s.puntos[2].marca).toBeCloseTo(85 * (1 + 6 / 30));
    // Solo dentro del rango
    const r = { desde: dia(2026, 12, 1, 0), hasta: dia(2026, 12, 6, 0) };
    expect(serieEjercicio(HISTORIAL, 'press-banca', r).puntos).toHaveLength(2);
  });

  it('en los ejercicios sin pesas cuenta repeticiones, no peso', () => {
    const s = serieEjercicio(HISTORIAL, 'dominadas');
    expect(s.tipo).toBe('reps');
    expect(s.puntos.map((p) => [p.marca, p.record])).toEqual([[10, false], [12, true]]);
  });

  it('ejercicios que más han mejorado en el periodo', () => {
    const r = rangoPeriodo('4s', HISTORIAL, HOY).actual;
    const m = masMejorados(HISTORIAL, r);
    expect(m.map((x) => x.id)).toEqual(['dominadas', 'press-banca']);
    expect(m[0].cambio).toBeCloseTo(0.2);
    expect(m[0].tipo).toBe('reps');
  });

  it('volumen por semana (o por mes en periodos largos) y su media', () => {
    const r = rangoPeriodo('4s', HISTORIAL, HOY).actual;
    const v = volumenPorTramo(HISTORIAL, r, HOY);
    expect(v.unidad).toBe('semana');
    expect(v.tramos).toHaveLength(5);
    expect(v.tramos.map((t) => t.volumen)).toEqual([0, 0, 0, 1300, 935]);
    expect(v.tramos[4].enCurso).toBe(true);
    expect(v.media).toBeCloseTo(1300 / 4);
    const anual = volumenPorTramo(HISTORIAL, rangoPeriodo('1a', HISTORIAL, HOY).actual, HOY);
    expect(anual.unidad).toBe('mes');
    expect(anual.tramos).toHaveLength(13);
    expect(anual.tramos.slice(-2).map((t) => t.volumen)).toEqual([1300, 935]);
  });

  it('calendario de días entrenados con niveles relativos', () => {
    const c = calendarioDias(HISTORIAL, 2, HOY);
    expect(c).toHaveLength(2);
    expect(c[0][0].fecha).toBe(new Date(2026, 10, 23).getTime());
    expect(c[0][1]).toMatchObject({ entrenos: 1, series: 2 });
    expect(c[0][3]).toMatchObject({ entrenos: 1, series: 3, nivel: 4 });
    expect(c[1][1].nivel).toBe(3);
    expect(c[1][6].futuro).toBe(true);
    expect(c[1][5].futuro).toBe(false);
    expect(c[0][0].nivel).toBe(0);
  });

  it('series por músculo dentro del periodo', () => {
    const r = { desde: dia(2026, 11, 26, 0), hasta: dia(2026, 12, 2, 0) };
    expect(musculosEnRango(HISTORIAL, r)).toEqual([
      { musculo: 'Espalda', series: 3 },
      { musculo: 'Cuádriceps', series: 1 },
      { musculo: 'Pecho', series: 1 },
    ]);
  });

  it('compara este mes con los mismos días del anterior', () => {
    const c = comparativaMeses(HISTORIAL, HOY);
    expect(c.nombreActual).toBe('Diciembre');
    expect(c.nombreAnterior).toBe('Noviembre');
    expect(c.diaHasta).toBe(5);
    // Del 1 al 5 de noviembre no hubo entrenos; en todo noviembre, 2.
    expect(c.metricas.map((m) => [m.id, m.actual, m.anterior, m.completo])).toEqual([
      ['entrenos', 2, 0, 2], ['volumen', 935, 0, 1300], ['series', 3, 0, 5],
    ]);
    // El 31 de marzo se compara con todo febrero (no se pasa de mes).
    expect(comparativaMeses([], new Date(2027, 2, 31)).diaHasta).toBe(28);
  });

  it('compara el coste de la misma cesta en cada supermercado', () => {
    const op = (precio: number) => ({ nombre: 'x', marca: null, precio, eurKg: precio, g: 1000, url: null, foto: null });
    const precios: Precios = {
      generado: '', fuente: { nombre: '', url: '', actualizado: '' },
      cadenas: [
        { id: 'a', nombre: 'A', productos: 1, fresco: true },
        { id: 'b', nombre: 'B', productos: 1, fresco: true },
        { id: 'c', nombre: 'C', productos: 1, fresco: true },
      ],
      ingredientes: {
        pan: { a: [op(2)], b: [op(1.5)], c: [op(0.5)] },
        leche: { a: [op(1)], b: [op(1.2)] },
        arroz: { a: [op(3)] },
      },
    };
    const nec = { pan: 500, leche: 1000, arroz: 1000 };
    // A y B: la cesta común es pan + leche; C no está activo.
    const r = comparativaCompra(precios, nec, ['a', 'b']);
    expect(r).toMatchObject({ comun: 2, productos: 3, modo: 'comun' });
    expect(r.filas.map((f) => [f.id, f.total, f.totalLista, f.encontrados, f.masBarata])).toEqual([
      ['b', 2.7, 2.7, 2, true], ['a', 3, 6, 3, false],
    ]);
    // Sin productos en común: se compara la lista y gana el más barato de los más completos.
    const sinComun = comparativaCompra({ ...precios, ingredientes: { pan: { a: [op(2)] }, leche: { b: [op(1)] }, arroz: { a: [op(3)] } } }, nec, ['a', 'b']);
    expect(sinComun.modo).toBe('lista');
    expect(sinComun.filas.find((f) => f.masBarata)?.id).toBe('a');
  });

  it('formatea horas', () => {
    expect(horas(0)).toBe('0 min');
    expect(horas(45 * 60_000)).toBe('45 min');
    expect(horas(125 * 60_000)).toBe('2 h 5 min');
    expect(horas(120 * 60_000)).toBe('2 h');
  });
});
