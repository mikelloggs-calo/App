import { describe, expect, it } from 'vitest';
import { RUTINAS_INICIALES, SEMANA_INICIAL } from '../../data/ejercicios.ts';
import {
  ajustarObjetivo, anadirEjercicio, anadirSerie, borrarRutina, buscarEjercicios, cerrarSesion, duracionTexto,
  editarSerie, escribirNumero, leerNumero, marcarSerie, moverEjercicio, nuevaRutina, nuevaSesion, quitarEjercicio,
  quitarSerie, type Sesion, progresoDescanso, ajustarDescanso,
} from '../../lib/entreno.ts';
import { desplazamientos, duracionToken } from './movimiento.ts';

const rutina = RUTINAS_INICIALES[0];

describe('registro de series', () => {
  it('añade y quita series copiando la última', () => {
    let s = nuevaSesion(rutina, [], 1);
    s = editarSerie(s, 0, rutina.ejercicios[0].series - 1, { kg: 70, reps: 6 }, []);
    s = anadirSerie(s, 0);
    const series = s.ejercicios[0].series;
    expect(series).toHaveLength(rutina.ejercicios[0].series + 1);
    expect(series[series.length - 1]).toEqual({ kg: 70, reps: 6, hecha: false });
    expect(quitarSerie(s, 0).ejercicios[0].series).toHaveLength(rutina.ejercicios[0].series);
  });

  it('recalcula el récord al editar una serie hecha', () => {
    const s1 = nuevaSesion(rutina, [], 1);
    s1.ejercicios[0].series = [{ kg: 60, reps: 8, hecha: true }];
    const historial: Sesion[] = [s1];
    let s2 = nuevaSesion(rutina, historial, 2);
    s2 = marcarSerie(s2, 0, 0, historial);
    expect(s2.ejercicios[0].series[0].record).toBe(false);
    s2 = editarSerie(s2, 0, 0, { kg: 70 }, historial);
    expect(s2.ejercicios[0].series[0]).toMatchObject({ kg: 70, hecha: true, record: true });
  });

  it('añade ejercicios con los pesos de la última vez o 3 series vacías', () => {
    const s1 = nuevaSesion(null, [], 1);
    expect(s1.ejercicios).toHaveLength(0);
    const conDominadas = anadirEjercicio(s1, 'dominadas', []);
    expect(conDominadas.ejercicios[0].series).toEqual(Array(3).fill({ kg: 0, reps: null, hecha: false }));
    const prev = { ...s1, ejercicios: [{ id: 'jalon', series: [{ kg: 50, reps: 10, hecha: true }, { kg: 55, reps: 8, hecha: false }] }] };
    const s2 = anadirEjercicio(s1, 'jalon', [prev]);
    expect(s2.ejercicios[0].series).toEqual([{ kg: 50, reps: 10, hecha: false }]);
    expect(quitarEjercicio(s2, 0).ejercicios).toHaveLength(0);
  });

  it('al cerrar guarda solo lo hecho, o nada si no se hizo ninguna serie', () => {
    const s = nuevaSesion(rutina, [], 1000);
    expect(cerrarSesion(s, 5000)).toBeNull();
    const hecha = marcarSerie(s, 1, 0, []);
    const cerrada = cerrarSesion(hecha, 5000)!;
    expect(cerrada.fin).toBe(5000);
    expect(cerrada.ejercicios).toHaveLength(1);
    expect(cerrada.ejercicios[0]).toMatchObject({ id: rutina.ejercicios[1].id, series: [{ hecha: true }] });
  });
});

describe('formato', () => {
  it('lee números con coma o punto', () => {
    expect(leerNumero('72,5')).toBe(72.5);
    expect(leerNumero('72.')).toBe(72);
    expect(leerNumero('8')).toBe(8);
    expect(leerNumero('')).toBeNull();
    expect(leerNumero('abc')).toBeNull();
    expect(escribirNumero(72.5)).toBe('72,5');
    expect(escribirNumero(null)).toBe('');
  });
  it('duración legible', () => {
    expect(duracionTexto(30_000)).toBe('< 1 min');
    expect(duracionTexto(45 * 60_000)).toBe('45 min');
    expect(duracionTexto(65 * 60_000)).toBe('1 h 5 min');
    expect(duracionTexto(120 * 60_000)).toBe('2 h');
  });
  it('busca ejercicios sin tildes, agrupados por músculo', () => {
    const r = buscarEjercicios('cuadriceps');
    expect(r.map((g) => g.musculo)).toEqual(['Cuádriceps']);
    expect(buscarEjercicios('press').flatMap((g) => g.ejercicios.map((e) => e.id))).toContain('press-banca');
    expect(buscarEjercicios('zzz')).toEqual([]);
  });
});

describe('rutinas', () => {
  it('crea rutinas con nombre único', () => {
    const r1 = nuevaRutina([], 1);
    const r2 = nuevaRutina([r1], 1);
    expect(r1.nombre).toBe('Rutina nueva');
    expect(r2.nombre).toBe('Rutina nueva 2');
    expect(r2.id).not.toBe(r1.id);
  });
  it('reordena y ajusta dentro de los límites', () => {
    const r = moverEjercicio(rutina, 0, 1);
    expect(r.ejercicios[1].id).toBe(rutina.ejercicios[0].id);
    expect(moverEjercicio(rutina, 0, -1)).toBe(rutina);
    expect(ajustarObjetivo(rutina, 0, 'series', 100).ejercicios[0].series).toBe(10);
    expect(ajustarObjetivo(rutina, 0, 'reps', -100).ejercicios[0].reps).toBe(1);
  });
  it('al borrar una rutina, sus días pasan a descanso', () => {
    const { rutinas, semana } = borrarRutina(RUTINAS_INICIALES, SEMANA_INICIAL, 'empuje');
    expect(rutinas.some((r) => r.id === 'empuje')).toBe(false);
    expect(semana[0]).toBeNull();
    expect(semana[2]).toBe('tiron');
  });
});

describe('descanso', () => {
  it('calcula segundos y fracción restantes', () => {
    expect(progresoDescanso(null, 90, 0)).toEqual({ segundos: 0, fraccion: 0 });
    expect(progresoDescanso(90_000, 90, 0)).toEqual({ segundos: 90, fraccion: 1 });
    expect(progresoDescanso(90_000, 90, 45_000)).toEqual({ segundos: 45, fraccion: 0.5 });
    // Redondea los segundos hacia arriba y no baja de 0.
    expect(progresoDescanso(90_000, 90, 89_100).segundos).toBe(1);
    expect(progresoDescanso(90_000, 90, 100_000)).toEqual({ segundos: 0, fraccion: 0 });
    // Si se alarga por encima del total, la fracción no pasa de 1.
    expect(progresoDescanso(120_000, 90, 0).fraccion).toBe(1);
  });
  it('ajusta el descanso sin bajar de ahora ni de 15 s de total', () => {
    expect(ajustarDescanso(60_000, 90, 15, 0)).toEqual({ descansoFin: 75_000, descansoTotal: 105 });
    expect(ajustarDescanso(10_000, 20, -15, 5_000)).toEqual({ descansoFin: 5_000, descansoTotal: 15 });
  });
});

describe('movimiento', () => {
  it('FLIP: solo mueve los elementos que siguen y han cambiado de sitio', () => {
    const antes = new Map([['a', 0], ['b', 60], ['c', 120]]);
    const ahora = new Map([['b', 0], ['a', 60], ['c', 120], ['d', 180]]);
    expect([...desplazamientos(antes, ahora)]).toEqual([['b', 60], ['a', -60]]);
    expect(desplazamientos(new Map(), ahora).size).toBe(0);
  });
  it('lee duraciones de tokens en ms o s', () => {
    const el = {} as Element;
    const original = globalThis.getComputedStyle;
    const valores: Record<string, string> = { '--a': '200ms', '--b': '0.3s', '--c': '0ms', '--d': '' };
    globalThis.getComputedStyle = (() => ({ getPropertyValue: (k: string) => valores[k] ?? '' })) as unknown as typeof getComputedStyle;
    try {
      expect(duracionToken(el, '--a', 1)).toBe(200);
      expect(duracionToken(el, '--b', 1)).toBe(300);
      expect(duracionToken(el, '--c', 1)).toBe(0);
      expect(duracionToken(el, '--d', 7)).toBe(7);
    } finally {
      globalThis.getComputedStyle = original;
    }
  });
});
