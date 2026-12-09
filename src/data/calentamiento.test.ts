import { describe, expect, it } from 'vitest';
import { EJERCICIOS } from './ejercicios.ts';
import { ESTIRAMIENTOS, estiramientosDe, seriesAproximacion } from './calentamiento.ts';
import { ESTIRAMIENTOS as ANIMACIONES } from '../screens/entreno/demostracion/variantes.ts';
import { formas } from '../screens/entreno/demostracion/figura.ts';

describe('calentamiento', () => {
  it('cada ejercicio de la biblioteca tiene estiramientos y cada estiramiento su animación', () => {
    for (const e of EJERCICIOS) expect(estiramientosDe([e.id]).length, e.id).toBeGreaterThan(0);
    for (const e of ESTIRAMIENTOS) {
      expect(ANIMACIONES[e.id], e.id).toBeTruthy();
      expect(e.pasos.length).toBeGreaterThan(0);
      for (const f of formas(ANIMACIONES[e.id], 0.5, e.zona)) expect(f).toBeTruthy();
    }
  });

  it('el calentamiento de un entreno no repite estiramientos', () => {
    const lista = estiramientosDe(['press-banca', 'press-mancuernas', 'press-militar', 'sentadilla']).map((e) => e.id);
    expect(new Set(lista).size).toBe(lista.length);
    expect(lista).toEqual(['brazos-cruzados', 'pasar-palo', 'rodilla-pared', 'balanceo-pierna', 'sentadilla-sin-peso']);
    expect(estiramientosDe(['mi-ejercicio'])).toEqual([]);
  });

  it('series de aproximación por debajo del peso de trabajo, redondeadas al salto', () => {
    expect(seriesAproximacion('press-banca', 60, 2.5)).toEqual([
      { pct: 0.5, reps: 8, kg: 30 }, { pct: 0.7, reps: 5, kg: 42.5 }, { pct: 0.85, reps: 2, kg: 50 },
    ]);
    expect(seriesAproximacion('press-pecho-maquina', 40, 5)).toEqual([{ pct: 0.5, reps: 8, kg: 20 }, { pct: 0.75, reps: 3, kg: 30 }]);
    expect(seriesAproximacion('elevaciones-laterales', 8, 2)).toEqual([{ pct: 0.5, reps: 10, kg: 4 }]);
    // Peso muy bajo: no hay hueco para aproximar.
    expect(seriesAproximacion('elevaciones-laterales', 2, 2)).toEqual([]);
    expect(seriesAproximacion('dominadas', 0, 2.5)).toEqual([]);
    expect(seriesAproximacion('press-banca', null)).toEqual([{ pct: 0.5, reps: 8, kg: null }, { pct: 0.75, reps: 3, kg: null }]);
  });

  it('sin lenguaje de dieta ni de peso corporal', () => {
    const texto = ESTIRAMIENTOS.flatMap((e) => [e.nombre, ...e.pasos]).join(' ').toLowerCase();
    for (const p of ['calor', 'kcal', 'dieta', 'quemar', 'grasa', 'adelgaz']) expect(texto).not.toContain(p);
  });
});
