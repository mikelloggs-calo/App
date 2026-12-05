import { describe, expect, it } from 'vitest';
import { estadoInicial } from '../../lib/estado.ts';
import type { Precios } from '../../lib/compra.ts';
import type { Sesion } from '../../lib/entreno.ts';
import {
  cifrasEntreno, comidasHoy, duracion, entrenadoHoy, entrenosMes, fechaLarga, fechaRelativa, nombrePerfil, proximoEntreno,
  rachaSemanas, recordsRecientes, resumenCompra, saludo, semanaEntreno, siguienteEjercicio, ultimoEntreno,
} from './resumen.ts';

// Sábado 5 de diciembre de 2026, 10:00
const SABADO = new Date(2026, 11, 5, 10);

/** Sesión de prueba: `series` son pares [kg, reps] hechos de un ejercicio. */
function sesion(fecha: Date, ejercicio = 'press-banca', series: [number | null, number][] = [], extra: Partial<Sesion> = {}): Sesion {
  return {
    id: String(fecha.getTime()), nombre: 'Prueba', rutinaId: null, inicio: fecha.getTime(), fin: fecha.getTime() + 3_600_000,
    ejercicios: series.length ? [{ id: ejercicio, series: series.map(([kg, reps]) => ({ kg, reps, hecha: true })) }] : [],
    ...extra,
  };
}

describe('pestaña Hoy', () => {
  it('fecha larga en español con mayúscula', () => {
    expect(fechaLarga(SABADO)).toBe('Sábado, 5 de diciembre');
  });
  it('nombre solo si existe y no está vacío', () => {
    const e = estadoInicial();
    expect(nombrePerfil(e.perfil)).toBeNull();
    expect(nombrePerfil({ ...e.perfil, nombre: '  ' } as typeof e.perfil)).toBeNull();
    expect(nombrePerfil({ ...e.perfil, nombre: 'Ana' } as typeof e.perfil)).toBe('Ana');
  });
  it('estado de los días de la semana', () => {
    const e = estadoInicial();
    // Semana inicial: L empuje, X tirón, V pierna, S completo
    const lunes = new Date(2026, 10, 30, 18).getTime();
    e.historial = [{ id: '1', nombre: 'Empuje', rutinaId: 'empuje', inicio: lunes, fin: lunes + 3_600_000, ejercicios: [] }];
    const s = semanaEntreno(e, SABADO);
    expect(s.dias.map((d) => d.estado)).toEqual(['hecho', 'descanso', 'sin-hacer', 'descanso', 'sin-hacer', 'hoy', 'descanso']);
    expect(s.hechos).toBe(1);
    expect(s.planificados).toBe(4);
  });
  it('próximo entreno tras un descanso', () => {
    const e = estadoInicial();
    expect(proximoEntreno(e, 6)).toMatchObject({ enDias: 1, dia: 0 });
    expect(proximoEntreno({ ...e, semana: [null, null, null, null, null, null, null] }, 2)).toBeNull();
  });
  it('duración y fecha relativa', () => {
    expect(duracion(48 * 60_000)).toBe('48 min');
    expect(duracion(65 * 60_000)).toBe('1 h 05 min');
    expect(fechaRelativa(new Date(2026, 11, 4, 20).getTime(), SABADO)).toBe('Ayer');
    expect(fechaRelativa(new Date(2026, 11, 2, 20).getTime(), SABADO)).toBe('Hace 3 días');
  });
  it('comidas de hoy sin números nutricionales y sin precios no falla', () => {
    const e = estadoInicial();
    const r = comidasHoy(e, 0, null);
    expect(r.comidas.length).toBeGreaterThan(0);
    expect(r.coste).toBeNull();
    for (const c of r.comidas) expect(Object.keys(c)).not.toContain('macros');
  });
  it('compra: sin precios no falla y cuenta pendientes', () => {
    const e = estadoInicial();
    const r = resumenCompra(e, null);
    expect(r.pendientes).toBeGreaterThan(0);
    expect(r.precios).toBeNull();
  });
  it('compra: ahorro comparando solo los productos que tienen las dos cadenas', () => {
    const e = { ...estadoInicial(), cadena: 'a' };
    const op = (precio: number) => [{ nombre: 'x', marca: null, precio, eurKg: precio, g: 1000, url: null, foto: null }];
    const precios: Precios = {
      generado: '', fuente: { nombre: '', url: '', actualizado: '' },
      cadenas: [{ id: 'a', nombre: 'A', productos: 1, fresco: true }, { id: 'b', nombre: 'B', productos: 1, fresco: true }, { id: 'c', nombre: 'C', productos: 1, fresco: true }],
      ingredientes: { arroz: { a: op(3), b: op(1) }, pollo: { a: op(10), b: op(8), c: op(1) } },
    };
    const r = resumenCompra(e, precios);
    expect(r.precios?.cadena).toBe('A');
    // B: (3 − 1) + (10 − 8) = 4 €; C solo tiene pollo: 10 − 1 = 9 € en 1 producto.
    expect(r.precios?.alternativa).toEqual({ nombre: 'C', ahorro: 9, productos: 1 });
    // Si ninguna sale más barata en lo que tienen en común, no se sugiere nada.
    const sinAhorro = { ...precios, ingredientes: { arroz: { a: op(3), b: op(1) }, pollo: { a: op(10), b: op(12) } } };
    expect(resumenCompra(e, sinAhorro).precios?.alternativa).toBeNull();
  });

  it('saludo según la hora, con o sin nombre', () => {
    expect(saludo(null, new Date(2026, 11, 5, 8))).toBe('Buenos días');
    expect(saludo('Ana', new Date(2026, 11, 5, 16))).toBe('Buenas tardes, Ana');
    expect(saludo(null, new Date(2026, 11, 5, 23))).toBe('Buenas noches');
    expect(saludo(null, new Date(2026, 11, 5, 3))).toBe('Buenas noches');
  });
  it('entrenado hoy solo cuenta sesiones de hoy', () => {
    expect(entrenadoHoy([sesion(new Date(2026, 11, 5, 7))], SABADO)).toBe(true);
    expect(entrenadoHoy([sesion(new Date(2026, 11, 4, 23))], SABADO)).toBe(false);
  });
  it('siguiente ejercicio de la sesión en curso', () => {
    const s = sesion(SABADO, 'press-banca', [[60, 8]]);
    expect(siguienteEjercicio(s)).toBeNull();
    s.ejercicios.push({ id: 'id-que-no-existe', series: [{ kg: null, reps: null, hecha: false }] });
    expect(siguienteEjercicio(s)).toBe('id-que-no-existe');
  });
  it('racha de semanas: la semana en curso sin entreno no la rompe', () => {
    expect(rachaSemanas([], SABADO)).toBe(0);
    // Semanas del 16, 23 y 30 de noviembre (lunes); nada esta semana todavía… salvo en el segundo caso.
    const h = [sesion(new Date(2026, 10, 18)), sesion(new Date(2026, 10, 25)), sesion(new Date(2026, 10, 30)), sesion(new Date(2026, 11, 1))];
    expect(rachaSemanas(h, new Date(2026, 11, 7, 9))).toBe(3);
    expect(rachaSemanas(h, SABADO)).toBe(3);
    expect(rachaSemanas([...h, sesion(new Date(2026, 11, 5, 8))], new Date(2026, 11, 7, 9))).toBe(3);
    // Un hueco de una semana corta la racha.
    expect(rachaSemanas([sesion(new Date(2026, 10, 10)), sesion(new Date(2026, 11, 2))], SABADO)).toBe(1);
    // Si la última semana completa tampoco tiene entreno, la racha es 0.
    expect(rachaSemanas([sesion(new Date(2026, 10, 18))], SABADO)).toBe(0);
  });
  it('racha a través del cambio de hora', () => {
    // El horario de invierno empieza el 25 de octubre de 2026.
    const h = [sesion(new Date(2026, 9, 21)), sesion(new Date(2026, 9, 28)), sesion(new Date(2026, 10, 4))];
    expect(rachaSemanas(h, new Date(2026, 10, 5))).toBe(3);
  });
  it('entrenos de este mes', () => {
    const h = [sesion(new Date(2026, 10, 30)), sesion(new Date(2026, 11, 1)), sesion(new Date(2026, 11, 3)), sesion(new Date(2025, 11, 3))];
    expect(entrenosMes(h, SABADO)).toBe(2);
  });
  it('récords recientes: solo cuando se supera una marca anterior', () => {
    const h = [
      sesion(new Date(2026, 9, 1), 'press-banca', [[60, 5]]),
      sesion(new Date(2026, 10, 20), 'press-banca', [[62.5, 5], [50, 10]]),
      // Primera vez en sentadilla: no es récord.
      sesion(new Date(2026, 10, 21), 'sentadilla', [[80, 5]]),
      // Igualar no es récord.
      sesion(new Date(2026, 10, 28), 'sentadilla', [[80, 5]]),
      // Peso corporal: más repeticiones.
      sesion(new Date(2026, 10, 1), 'dominadas', [[null, 6]]),
      sesion(new Date(2026, 11, 2), 'dominadas', [[0, 8]]),
    ];
    const r = recordsRecientes(h, SABADO);
    expect(r).toEqual(['Press de banca', 'Dominadas']);
    // Hace más de 30 días ya no cuenta.
    expect(recordsRecientes(h, new Date(2027, 1, 1))).toEqual([]);
    expect(recordsRecientes([], SABADO)).toEqual([]);
  });
  it('series sin hacer no cuentan para récords', () => {
    const base = sesion(new Date(2026, 10, 1), 'press-banca', [[60, 5]]);
    const sinHacer = sesion(new Date(2026, 11, 1), 'press-banca', [[100, 5]]);
    sinHacer.ejercicios[0].series[0].hecha = false;
    expect(recordsRecientes([base, sinHacer], SABADO)).toEqual([]);
  });
  it('cifras de entreno juntas y sin datos corporales ni de comida', () => {
    const c = cifrasEntreno([sesion(new Date(2026, 11, 1))], SABADO);
    expect(c).toEqual({ racha: 1, mes: 1, records: [] });
    expect(Object.keys(c).join(' ')).not.toMatch(/peso|kcal|calor|macro|prote/i);
  });
  it('último entreno: el más reciente con sus récords', () => {
    const a = sesion(new Date(2026, 11, 1), 'press-banca', [[60, 5]]);
    const b = sesion(new Date(2026, 11, 3), 'press-banca', [[70, 5]]);
    b.ejercicios[0].series[0].record = true;
    const u = ultimoEntreno([b, a]);
    expect(u?.sesion).toBe(b);
    expect(u).toMatchObject({ volumen: 350, series: 1, records: 1, ms: 3_600_000 });
    expect(ultimoEntreno([])).toBeNull();
  });
});
