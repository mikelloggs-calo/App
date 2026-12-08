import { describe, expect, it } from 'vitest';
import { EJERCICIOS } from '../data/ejercicios.ts';
import { MOVIMIENTOS } from '../data/movimientos.ts';
import type { Rutina } from '../data/ejercicios.ts';
import { nuevaSesion, type Sesion } from './entreno.ts';
import { analizar, aplicar, pesosObjetivo, planProximo, salto, visibles } from './sugerencias.ts';
import { sustituirEnRutina, sustituirEnSesion, sustitutos } from './sustitutos.ts';

const DIA = 24 * 3600 * 1000;
const HOY = new Date('2026-12-08T10:00:00');

/** Sesión con un ejercicio: lista de [kg, reps]. */
function ses(n: number, id: string, series: [number, number][], rutinaId = 'r1'): Sesion {
  const inicio = HOY.getTime() - (20 - n) * DIA;
  return {
    id: `s${n}`, nombre: 'R', rutinaId, inicio, fin: inicio + 3600_000,
    ejercicios: [{ id, series: series.map(([kg, reps]) => ({ kg, reps, hecha: true })) }],
  };
}

const rutina = (ejercicios: Rutina['ejercicios'], id = 'r1'): Rutina => ({ id, nombre: 'Rutina', ejercicios });
const semanaCon = (id = 'r1') => [id, null, null, null, null, null, null];

describe('movimientos', () => {
  it('todos los ejercicios de la biblioteca tienen patrón y material', () => {
    const sin = EJERCICIOS.filter((e) => !MOVIMIENTOS[e.id]).map((e) => e.id);
    expect(sin).toEqual([]);
  });
  it('no hay movimientos de ejercicios que no existen', () => {
    const ids = new Set(EJERCICIOS.map((e) => e.id));
    expect(Object.keys(MOVIMIENTOS).filter((id) => !ids.has(id))).toEqual([]);
  });
});

describe('sugerencias de peso', () => {
  const r = [rutina([{ id: 'press-pecho-maquina', series: 3, reps: 8 }])];

  it('sin datos suficientes no sugiere nada', () => {
    const a = analizar({ rutinas: r, semana: semanaCon(), historial: [ses(1, 'press-pecho-maquina', [[60, 8], [60, 8], [60, 8]])] }, HOY);
    expect(a.sugerencias).toEqual([]);
    expect(a.conDatos).toBe(0);
  });

  it('dos sesiones completas seguidas con el mismo peso: subir', () => {
    const historial = [
      ses(1, 'press-pecho-maquina', [[57.5, 8], [57.5, 8], [57.5, 8]]),
      ses(2, 'press-pecho-maquina', [[60, 8], [60, 8], [60, 8]]),
      ses(3, 'press-pecho-maquina', [[60, 8], [60, 9], [60, 8]]),
    ];
    const a = analizar({ rutinas: r, semana: semanaCon(), historial }, HOY);
    expect(a.sugerencias).toHaveLength(1);
    expect(a.sugerencias[0]).toMatchObject({ tipo: 'subir-peso', accion: { tipo: 'objetivo', kg: 62.5, desde: 60 } });
  });

  it('si una serie no llega a las repeticiones, no sube', () => {
    const historial = [
      ses(1, 'press-pecho-maquina', [[60, 8], [60, 8], [60, 8]]),
      ses(2, 'press-pecho-maquina', [[60, 8], [60, 8], [60, 6]]),
    ];
    expect(analizar({ rutinas: r, semana: semanaCon(), historial }, HOY).sugerencias).toEqual([]);
  });

  it('quedarse corto dos veces con pocas repeticiones: bajar algo el peso', () => {
    const historial = [
      ses(1, 'press-pecho-maquina', [[70, 5], [70, 5], [70, 4]]),
      ses(2, 'press-pecho-maquina', [[70, 5], [70, 4], [70, 4]]),
    ];
    const [s] = analizar({ rutinas: r, semana: semanaCon(), historial }, HOY).sugerencias;
    expect(s).toMatchObject({ tipo: 'bajar-peso', accion: { tipo: 'objetivo', kg: 67.5 } });
  });

  it('quedarse corto con muchas repeticiones: bajar el objetivo de repeticiones', () => {
    const rr = [rutina([{ id: 'sentadilla-bulgara', series: 3, reps: 20 }])];
    const historial = [
      ses(1, 'sentadilla-bulgara', [[20, 14], [20, 13], [20, 12]]),
      ses(2, 'sentadilla-bulgara', [[20, 14], [20, 12], [20, 12]]),
    ];
    const [s] = analizar({ rutinas: rr, semana: semanaCon(), historial }, HOY).sugerencias;
    expect(s.tipo).toBe('ajustar-reps');
    expect(s.accion).toEqual({ tipo: 'reps', ejercicioId: 'sentadilla-bulgara', reps: 13 });
    expect(aplicar(rr, s.accion!)[0].ejercicios[0].reps).toBe(13);
  });

  it('ejercicios por tiempo suben segundos en la rutina', () => {
    const rr = [rutina([{ id: 'plancha', series: 3, reps: 30 }])];
    const historial = [ses(1, 'plancha', [[0, 30], [0, 30], [0, 30]]), ses(2, 'plancha', [[0, 32], [0, 30], [0, 30]])];
    const [s] = analizar({ rutinas: rr, semana: semanaCon(), historial }, HOY).sugerencias;
    expect(s).toMatchObject({ tipo: 'subir-reps', accion: { tipo: 'reps', reps: 40 } });
  });

  it('datos de hace más de 6 semanas no cuentan para el peso', () => {
    const viejas = [
      ses(-40, 'press-pecho-maquina', [[60, 8], [60, 8], [60, 8]]),
      ses(-39, 'press-pecho-maquina', [[60, 8], [60, 8], [60, 8]]),
    ];
    expect(analizar({ rutinas: r, semana: semanaCon(), historial: viejas }, HOY).sugerencias).toEqual([]);
  });

  it('estancado: propone un ejercicio del mismo movimiento con material parecido', () => {
    const rr = [rutina([{ id: 'remo-sentado-maquina', series: 3, reps: 10 }])];
    const historial = [
      ses(1, 'remo-sentado-maquina', [[60, 9], [60, 9], [60, 8]]),
      ses(2, 'remo-sentado-maquina', [[60, 9], [60, 8], [60, 8]]),
      ses(3, 'remo-sentado-maquina', [[60, 9], [60, 9], [60, 8]]),
      ses(4, 'remo-sentado-maquina', [[60, 9], [60, 8], [60, 8]]),
      ses(5, 'remo-sentado-maquina', [[60, 9], [60, 9], [60, 8]]),
    ];
    const [s] = analizar({ rutinas: rr, semana: semanaCon(), historial }, HOY).sugerencias;
    expect(s.tipo).toBe('estancado');
    expect(s.accion).toEqual({ tipo: 'sustituir', ejercicioId: 'remo-sentado-maquina', nuevoId: 'remo-polea' });
    expect(aplicar(rr, s.accion!)[0].ejercicios[0]).toEqual({ id: 'remo-polea', series: 3, reps: 10 });
  });

  it('el salto de peso sale de tu historial (placas de tu máquina) o del material', () => {
    const h = [ses(1, 'jalon-maquina', [[45, 8]]), ses(2, 'jalon-maquina', [[50, 8]])];
    expect(salto(h, 'jalon-maquina')).toBe(5);
    expect(salto([], 'curl-mancuernas')).toBe(2);
    expect(salto([], 'sentadilla')).toBe(5);
    expect(salto([], 'extension-cuadriceps')).toBe(2.5);
  });

  it('«Ahora no» oculta la sugerencia y su peso deja de usarse', () => {
    const historial = [
      ses(1, 'press-pecho-maquina', [[60, 8], [60, 8], [60, 8]]),
      ses(2, 'press-pecho-maquina', [[60, 8], [60, 8], [60, 8]]),
    ];
    const a = analizar({ rutinas: r, semana: semanaCon(), historial }, HOY);
    expect(pesosObjetivo(visibles(a, []))).toEqual({ 'press-pecho-maquina': 62.5 });
    expect(pesosObjetivo(visibles(a, [a.sugerencias[0].id]))).toEqual({});
  });
});

describe('volumen semanal', () => {
  it('propone añadir un ejercicio al músculo que se queda corto, en una rutina de la misma zona', () => {
    const sup = rutina([
      { id: 'press-pecho-maquina', series: 4, reps: 8 }, { id: 'jalon-maquina', series: 4, reps: 8 },
      { id: 'remo-sentado-maquina', series: 4, reps: 8 }, { id: 'press-hombro-maquina', series: 6, reps: 8 },
      { id: 'press-inclinado-maquina', series: 4, reps: 8 }, { id: 'curl-biceps-maquina', series: 4, reps: 8 },
      { id: 'jalon-triceps-cuerda', series: 4, reps: 8 },
    ], 'sup');
    const inf = rutina([
      { id: 'prensa', series: 4, reps: 10 }, { id: 'curl-femoral', series: 4, reps: 10 },
      { id: 'peso-muerto-rumano', series: 3, reps: 10 }, { id: 'hip-thrust-maquina', series: 6, reps: 10 },
      { id: 'extension-cuadriceps', series: 3, reps: 10 }, { id: 'plancha', series: 4, reps: 30 },
    ], 'inf');
    const historial = [1, 2, 3, 4].map((n) => ses(n, 'prensa', [[100, 10]], 'inf'));
    const a = analizar({ rutinas: [sup, inf], semana: ['sup', 'inf', null, null, null, null, null], historial }, HOY);
    const gemelo = a.sugerencias.find((s) => s.tipo === 'anadir-ejercicio' && s.titulo.startsWith('Gemelo'));
    expect(gemelo?.accion).toMatchObject({ tipo: 'anadir', rutinaId: 'inf' });
    const nuevas = aplicar([sup, inf], gemelo!.accion!);
    expect(nuevas[1].ejercicios.at(-1)?.id).toBe((gemelo!.accion as { ejercicioId: string }).ejercicioId);
    // Ningún otro músculo se queda corto en esta semana.
    expect(a.sugerencias.filter((s) => s.tipo === 'anadir-ejercicio')).toHaveLength(1);
  });

  it('con pocos entrenos no opina sobre el volumen', () => {
    const a = analizar({ rutinas: [rutina([{ id: 'prensa', series: 3, reps: 10 }])], semana: semanaCon(), historial: [] }, HOY);
    expect(a.sugerencias).toEqual([]);
  });
});

describe('plan del próximo entreno', () => {
  it('usa los pesos propuestos y salta la rutina de hoy si ya está hecha', () => {
    const r1 = rutina([{ id: 'press-pecho-maquina', series: 3, reps: 8 }], 'r1');
    const r2 = rutina([{ id: 'prensa', series: 3, reps: 10 }], 'r2');
    const semana = [null, 'r1', null, 'r2', null, null, null]; // HOY es martes
    const historial = [ses(1, 'press-pecho-maquina', [[60, 8]]), ses(2, 'prensa', [[100, 10]], 'r2')];
    const plan = planProximo({ rutinas: [r1, r2], semana, historial }, { 'press-pecho-maquina': 62.5 }, HOY);
    expect(plan?.rutina.id).toBe('r1');
    expect(plan?.enDias).toBe(0);
    expect(plan?.ejercicios[0]).toMatchObject({ kg: 62.5, cambio: 2.5 });

    const hechaHoy: Sesion = { ...ses(3, 'press-pecho-maquina', [[60, 8]]), inicio: HOY.getTime() - 3600_000 };
    const despues = planProximo({ rutinas: [r1, r2], semana, historial: [...historial, hechaHoy] }, {}, HOY);
    expect(despues?.rutina.id).toBe('r2');
    expect(despues?.enDias).toBe(2);
  });

  it('nuevaSesion rellena el peso propuesto en todas las series', () => {
    const r1 = rutina([{ id: 'press-pecho-maquina', series: 3, reps: 8 }]);
    const s = nuevaSesion(r1, [ses(1, 'press-pecho-maquina', [[60, 8], [60, 8], [55, 8]])], 1, { 'press-pecho-maquina': 62.5 });
    expect(s.ejercicios[0].series.map((x) => [x.kg, x.reps])).toEqual([[62.5, 8], [62.5, 8], [62.5, 8]]);
  });
});

describe('sustitutos', () => {
  it('primero el mismo movimiento con otro material, nunca el propio ni los excluidos', () => {
    const l = sustitutos('press-pecho-maquina', [], ['press-mancuernas']);
    expect(l[0].parecido).toBe('mismo-movimiento');
    expect(l.map((s) => s.ejercicio.id)).not.toContain('press-pecho-maquina');
    expect(l.map((s) => s.ejercicio.id)).not.toContain('press-mancuernas');
    expect(l.every((s) => s.ejercicio.musculo === 'Pecho')).toBe(true);
  });

  it('los que ya has hecho suben en la lista', () => {
    const h = [ses(1, 'puente-gluteo', [[0, 15]])];
    expect(sustitutos('hip-thrust-maquina', h)[0].ejercicio.id).toBe('puente-gluteo');
    expect(sustitutos('hip-thrust-maquina', h)[0].conocido).toBe(true);
  });

  it('en la sesión, las series hechas se quedan y las que faltan pasan al sustituto', () => {
    const r1 = rutina([{ id: 'press-pecho-maquina', series: 3, reps: 8 }]);
    let s = nuevaSesion(r1, [], 1);
    s = { ...s, ejercicios: [{ ...s.ejercicios[0], series: s.ejercicios[0].series.map((x, i) => ({ ...x, kg: 60, hecha: i === 0 })) }] };
    const h = [ses(1, 'press-mancuernas', [[22, 10]])];
    const nueva = sustituirEnSesion(s, 0, 'press-mancuernas', h);
    expect(nueva.ejercicios.map((e) => [e.id, e.series.length])).toEqual([['press-pecho-maquina', 1], ['press-mancuernas', 2]]);
    expect(nueva.ejercicios[1].series[0]).toEqual({ kg: 22, reps: 8, hecha: false });

    const sinHechas = sustituirEnSesion(nuevaSesion(r1, [], 1), 0, 'press-mancuernas', []);
    expect(sinHechas.ejercicios.map((e) => [e.id, e.series.length])).toEqual([['press-mancuernas', 3]]);
  });

  it('en la rutina conserva series y repeticiones y no duplica ejercicios', () => {
    const r1 = rutina([{ id: 'press-pecho-maquina', series: 4, reps: 8 }, { id: 'jalon-maquina', series: 3, reps: 10 }]);
    expect(sustituirEnRutina(r1, 'press-pecho-maquina', 'press-banca').ejercicios[0]).toEqual({ id: 'press-banca', series: 4, reps: 8 });
    expect(sustituirEnRutina(r1, 'press-pecho-maquina', 'jalon-maquina')).toBe(r1);
  });
});
