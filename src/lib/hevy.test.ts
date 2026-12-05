// Pruebas de la importación de Hevy. Todos los datos son inventados.
import { describe, expect, it } from 'vitest';
import { EJERCICIOS_POR_ID } from '../data/ejercicios.ts';
import {
  PLANTILLAS_HEVY, recalcularRecords, redondearKg, rutinasDeHevy, semanaDeHevy, sesionesDeHevy, unirHistorial,
  type EntrenoHevy, type Omitido, type RutinaHevy, type SerieHevy,
} from './hevy.ts';
import { sanearEstado } from './seguridad.ts';

const n = (weight_kg: number | null, reps: number | null, extra: Partial<SerieHevy> = {}): SerieHevy => ({ type: 'normal', weight_kg, reps, ...extra });
const PRESS = '7EB3F7C3';
const JALON = '473CF5B8';
const PLANCHA = 'C6C9B8A0';
const CAMINAR = '33EDD7DB';

const rutinas: RutinaHevy[] = [
  {
    id: 'r1', title: ' Torso ', exercises: [
      { exercise_template_id: PRESS, title: 'Chest Press (Machine)', sets: [n(40, 10), n(40, 10), n(40, 8), { type: 'warmup', weight_kg: 20, reps: 15 }] },
      { exercise_template_id: PLANCHA, title: 'Plank', sets: [n(null, null, { duration_seconds: 30 }), n(null, null, { duration_seconds: 30 })] },
      { exercise_template_id: CAMINAR, title: 'Walking', sets: [n(null, null, { distance_meters: 500, duration_seconds: 300 })] },
      { exercise_template_id: 'ZZZ', title: 'Inventado', sets: [n(10, 10)] },
      { exercise_template_id: JALON, title: 'Lat Pulldown (Machine)', sets: Array.from({ length: 14 }, () => n(30, 80)) },
    ],
  },
  { id: 'r2', title: '', exercises: [] },
];

const entreno = (id: string, dia: string, ejercicios: EntrenoHevy['exercises'], routine_id: string | null = 'r1'): EntrenoHevy => ({
  id, title: `Entreno ${id}`, routine_id, start_time: `${dia}T12:00:00+00:00`, end_time: `${dia}T13:05:00+00:00`, exercises: ejercicios,
});

describe('rutinasDeHevy', () => {
  it('convierte series, reps objetivo y nombre, con ids deterministas', () => {
    const omitidos: Omitido[] = [];
    const [r1, r2] = rutinasDeHevy(rutinas, { omitidos });
    expect(r1).toEqual({
      id: 'hevy-r1', nombre: 'Torso', ejercicios: [
        { id: 'press-pecho-maquina', series: 3, reps: 10 }, // sin la de calentamiento
        { id: 'plancha', series: 2, reps: 30 }, // segundos en reps
        { id: 'jalon-maquina', series: 10, reps: 50 }, // acotado a los límites de la app
      ],
    });
    expect(r2).toEqual({ id: 'hevy-r2', nombre: 'Rutina de Hevy', ejercicios: [] });
    expect(omitidos.map((o) => o.motivo)).toEqual(['sin-soporte', 'desconocido']);
  });

  it('las rutinas convertidas pasan la validación de copias', () => {
    const r = rutinasDeHevy(rutinas);
    expect(sanearEstado({ rutinas: r }).rutinas).toEqual(r);
  });
});

describe('sesionesDeHevy', () => {
  const entrenos: EntrenoHevy[] = [
    entreno('b', '2026-03-04', [
      { exercise_template_id: PRESS, sets: [{ type: 'warmup', weight_kg: 20, reps: 10 }, n(42.3, 10), n(40, 10, { type: 'failure' })] },
      { exercise_template_id: CAMINAR, sets: [n(null, null, { distance_meters: 1000, duration_seconds: 600 })] },
    ], null),
    entreno('a', '2026-03-02', [
      { exercise_template_id: PRESS, sets: [n(40, 10), n(40, 8)] },
      { exercise_template_id: PLANCHA, sets: [n(null, null, { duration_seconds: 45.4 })] },
    ]),
    entreno('vacio', '2026-03-03', [{ exercise_template_id: CAMINAR, sets: [n(null, null, { duration_seconds: 900 })] }]),
  ];

  it('ordena por fecha, marca hechas, convierte fechas y duración', () => {
    const [a, b, ...resto] = sesionesDeHevy(entrenos);
    expect(resto).toEqual([]); // el entreno solo de caminar no se importa
    expect(a).toMatchObject({ id: 'hevy-a', nombre: 'Entreno a', rutinaId: 'hevy-r1', inicio: Date.UTC(2026, 2, 2, 12), fin: Date.UTC(2026, 2, 2, 13, 5) });
    expect(a.ejercicios[1]).toEqual({ id: 'plancha', series: [{ kg: 0, reps: 45, hecha: true, record: false }] });
    expect(b.rutinaId).toBeNull();
    expect(b.ejercicios).toHaveLength(1);
    expect(b.ejercicios[0].series.map((s) => [s.kg, s.reps, s.hecha])).toEqual([[42.5, 10, true], [40, 10, true]]);
  });

  it('recalcula los récords en orden cronológico', () => {
    const [a, b] = sesionesDeHevy(entrenos);
    expect(a.ejercicios[0].series.map((s) => s.record)).toEqual([false, false]); // primera vez: sin récord
    expect(b.ejercicios[0].series.map((s) => s.record)).toEqual([true, false]); // 42,5 × 10 supera 40 × 10
  });

  it('apunta lo que se queda fuera', () => {
    const omitidos: Omitido[] = [];
    sesionesDeHevy(entrenos, { omitidos });
    expect(omitidos.filter((o) => o.motivo === 'calentamiento')).toHaveLength(1);
    expect(omitidos.filter((o) => o.motivo === 'sin-soporte')).toHaveLength(2);
  });

  it('importar dos veces no duplica', () => {
    const s = sesionesDeHevy(entrenos);
    const propia = { id: '123', nombre: 'Libre', rutinaId: null, inicio: Date.UTC(2026, 2, 3), ejercicios: [] };
    const unido = unirHistorial(unirHistorial([propia], s), sesionesDeHevy(entrenos));
    expect(unido.map((x) => x.id)).toEqual(['hevy-a', '123', 'hevy-b']);
  });

  it('las sesiones convertidas pasan la validación de copias', () => {
    const s = sesionesDeHevy(entrenos);
    expect(sanearEstado({ historial: s }).historial).toEqual(s);
  });
});

describe('utilidades', () => {
  it('redondea kilos a 0,5', () => {
    expect([redondearKg(22.7), redondearKg(22.2), redondearKg(40)]).toEqual([22.5, 22, 40]);
  });

  it('todas las plantillas apuntan a ejercicios de la biblioteca', () => {
    for (const id of Object.values(PLANTILLAS_HEVY)) expect(EJERCICIOS_POR_ID[id], id).toBeDefined();
  });

  it('recalcularRecords no cuenta como récord una serie sin peso', () => {
    const s = (inicio: number, kg: number, reps: number) => ({ id: String(inicio), nombre: 'x', rutinaId: null, inicio, ejercicios: [{ id: 'plancha', series: [{ kg, reps, hecha: true }] }] });
    const r = recalcularRecords([s(2, 0, 60), s(1, 0, 30)]);
    expect(r.flatMap((x) => x.ejercicios[0].series.map((y) => y.record))).toEqual([false, false]);
  });
});

describe('semanaDeHevy', () => {
  // Mediodía UTC: el mismo día de la semana en cualquier zona horaria de Europa o América.
  const ses = (rutinaId: string | null, y: number, m: number, d: number) => ({ id: `${rutinaId}-${d}-${m}`, nombre: 'x', rutinaId, inicio: Date.UTC(y, m - 1, d, 12), ejercicios: [] });
  const hoy = new Date(Date.UTC(2026, 5, 30, 12)); // martes 30-6-2026

  it('asigna a cada rutina su día más frecuente', () => {
    const h = [
      ses('A', 2026, 6, 1), ses('A', 2026, 6, 8), ses('A', 2026, 6, 15), ses('A', 2026, 6, 17), // 3 lunes, 1 miércoles
      ses('B', 2026, 6, 4), ses('B', 2026, 6, 11), // jueves
      ses(null, 2026, 6, 20), // libre: no cuenta
    ];
    expect(semanaDeHevy(h, { hoy })).toEqual(['A', null, null, 'B', null, null, null]);
  });

  it('resuelve choques y empates, y solo mira las últimas semanas', () => {
    const h = [
      ses('A', 2026, 6, 1), ses('A', 2026, 6, 8), ses('A', 2026, 6, 15), // 3 lunes
      ses('B', 2026, 6, 22), ses('B', 2026, 6, 29), ses('B', 2026, 6, 24), // 2 lunes, 1 miércoles: el lunes ya es de A
      ses('C', 2026, 6, 5), ses('C', 2026, 6, 13), // viernes
      ses('C', 2026, 6, 26), // viernes (2) frente a sábado (1)
      ses('D', 2026, 1, 6), // hace más de 6 semanas: se ignora
    ];
    expect(semanaDeHevy(h, { hoy })).toEqual(['A', null, 'B', null, 'C', null, null]);
    expect(semanaDeHevy(h, { hoy, rutinasValidas: ['A'] })).toEqual(['A', null, null, null, null, null, null]);
  });

  it('sin entrenos recientes usa todo el historial', () => {
    expect(semanaDeHevy([ses('A', 2025, 1, 7)], { hoy })[1]).toBe('A');
  });
});
