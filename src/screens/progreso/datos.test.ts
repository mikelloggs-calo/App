import { describe, expect, it } from 'vitest';
import type { Sesion } from '../../lib/entreno.ts';
import {
  conSigno, ejerciciosPorFrecuencia, escala, etiquetasVisibles, franja, haceTiempo, posicionesX, recordsPersonales, resumen,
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

  it('resume la semana actual frente a la anterior', () => {
    const r = resumen(HISTORIAL, HOY);
    expect(r.total).toBe(4);
    expect(r.semana).toBe(2);
    expect(r.volumen).toBe(85 * 5 + 85 * 6);
    expect(r.volumenAnterior).toBe(800 + 500);
    expect(r.cambio).toBeCloseTo((935 - 1300) / 1300);
    expect(resumen([], HOY)).toMatchObject({ total: 0, semana: 0, volumen: 0, cambio: null });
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

  it('reparte el ancho en franjas táctiles sin huecos ni solapes', () => {
    const xs = [0, 0.1, 0.5, 1];
    const f = xs.map((_, i) => franja(xs, i));
    for (let i = 0; i < xs.length; i++) {
      expect(f[i][0]).toBeLessThanOrEqual(xs[i]);
      expect(f[i][1]).toBeGreaterThanOrEqual(xs[i]);
      if (i) expect(f[i][0]).toBeCloseTo(f[i - 1][1]);
    }
    expect(franja([0.5], 0)).toEqual([0, 1]);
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
});
