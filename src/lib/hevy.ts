// Importación desde Hevy: convierte rutinas y entrenos (formato de la API de Hevy) a los tipos
// de la app. Funciones puras, sin red: quien llama descarga los datos y guarda el resultado.
//
// - Los ejercicios se casan por `exercise_template_id` (estable en Hevy, no depende del idioma).
// - Ids deterministas ('hevy-<id>'): importar dos veces no duplica nada (ver `unirHistorial`).
// - Las series de calentamiento no se importan: la app no las distingue y falsearían récords y volumen.
// - Los ejercicios de distancia (caminar) no se importan: las series solo guardan kg y reps.
import { EJERCICIOS_POR_ID, type Rutina } from '../data/ejercicios.ts';
import { unoRM, type EjercicioSesion, type Serie, type Sesion } from './entreno.ts';

// ---------------------------------------------------------------------------
// Formato de Hevy (solo los campos que se usan; todo lo demás se ignora).

export interface SerieHevy {
  type?: string | null;
  weight_kg?: number | null;
  reps?: number | null;
  distance_meters?: number | null;
  duration_seconds?: number | null;
}

export interface EjercicioHevy {
  title?: string | null;
  exercise_template_id: string;
  sets: SerieHevy[];
}

export interface RutinaHevy {
  id: string;
  title?: string | null;
  exercises: EjercicioHevy[];
}

export interface EntrenoHevy {
  id: string;
  title?: string | null;
  routine_id?: string | null;
  start_time: string;
  end_time?: string | null;
  exercises: EjercicioHevy[];
}

// ---------------------------------------------------------------------------
// Ejercicios de Hevy (plantillas) → ejercicios de la biblioteca.

/** `exercise_template_id` de Hevy → id de ejercicio de la app. */
export const PLANTILLAS_HEVY: Readonly<Record<string, string>> = {
  '68CE0B9B': 'hip-thrust-maquina', // Hip Thrust (Machine)
  B5D3A742: 'sentadilla-bulgara', // Bulgarian Split Squat (Dumbbell)
  '2A48E443': 'peso-muerto-piernas-estiradas', // Straight Leg Deadlift
  F4B4C6EE: 'abduccion-cadera-maquina', // Hip Abduction (Machine)
  '8BEBFED6': 'aduccion-cadera-maquina', // Hip Adduction (Machine)
  B8127AD1: 'curl-femoral', // Lying Leg Curl (Machine)
  '47B9DF13': 'extension-gemelos-maquina', // Calf Extension (Machine)
  FBF92739: 'press-inclinado-maquina', // Incline Chest Press (Machine)
  '1DF4A847': 'remo-sentado-maquina', // Seated Row (Machine)
  '9DCE2D64': 'mariposa-maquina', // Butterfly (Pec Deck)
  D5D0354D: 'elevacion-lateral-maquina', // Lateral Raise (Machine)
  D8281C62: 'vuelos-posteriores-maquina', // Rear Delt Reverse Fly (Machine)
  AF328E3D: 'curl-biceps-maquina', // Bicep Curl (Machine)
  ADA8623C: 'curl-biceps-polea', // Bicep Curl (Cable)
  '93A552C6': 'extension-polea', // Triceps Pushdown
  '94B7239B': 'jalon-triceps-cuerda', // Triceps Rope Pushdown
  '0EB695C9': 'prensa-horizontal', // Leg Press Horizontal (Machine)
  '72CFFAD5': 'peso-muerto-rumano-manc', // Romanian Deadlift (Dumbbell)
  '20C1A3CB': 'sentadilla-split-manc', // Split Squat (Dumbbell)
  '75A4F6C4': 'extension-cuadriceps', // Leg Extension (Machine)
  '7EB3F7C3': 'press-pecho-maquina', // Chest Press (Machine)
  '473CF5B8': 'jalon-maquina', // Lat Pulldown (Machine)
  '9237BAD1': 'press-hombro-maquina', // Seated Shoulder Press (Machine)
  C6C9B8A0: 'plancha', // Plank (segundos en reps)
};

/** Plantillas conocidas que la app aún no puede guardar (series de distancia). */
export const PLANTILLAS_SIN_SOPORTE: Readonly<Record<string, string>> = {
  '33EDD7DB': 'Caminar (distancia y tiempo)', // Walking
};

export type MotivoOmitido = 'sin-soporte' | 'desconocido' | 'calentamiento' | 'vacia';

/** Algo que no se ha importado, para contárselo al usuario. */
export interface Omitido {
  motivo: MotivoOmitido;
  plantilla: string;
  titulo: string;
  /** Series afectadas */
  series: number;
}

export interface OpcionesHevy {
  /** Plantilla de Hevy → id de ejercicio. Por defecto, PLANTILLAS_HEVY. */
  mapa?: Readonly<Record<string, string>>;
  /** Si se pasa, aquí se apunta lo que se queda fuera. */
  omitidos?: Omitido[];
}

export const idHevy = (id: string) => `hevy-${id}`;

/** Kilos redondeados a 0,5. */
export const redondearKg = (kg: number) => Math.round(kg * 2) / 2;

const finito = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function ejercicioApp(ej: EjercicioHevy, mapa: Readonly<Record<string, string>>, omitidos?: Omitido[]): string | null {
  const id = mapa[ej.exercise_template_id];
  if (id && EJERCICIOS_POR_ID[id]) return id;
  omitidos?.push({
    motivo: PLANTILLAS_SIN_SOPORTE[ej.exercise_template_id] ? 'sin-soporte' : 'desconocido',
    plantilla: ej.exercise_template_id,
    titulo: ej.title ?? ej.exercise_template_id,
    series: ej.sets?.length ?? 0,
  });
  return null;
}

/** Serie de Hevy → serie de la app (hecha). null si no sirve (calentamiento o sin datos). */
function serieApp(ejercicioId: string, s: SerieHevy): Serie | null {
  if (s.type === 'warmup') return null;
  const ej = EJERCICIOS_POR_ID[ejercicioId];
  if (ej?.medida === 'tiempo') {
    // Convenio de la biblioteca: segundos en reps y kg = lastre.
    if (!finito(s.duration_seconds) || s.duration_seconds <= 0) return null;
    return { kg: finito(s.weight_kg) ? redondearKg(s.weight_kg) : 0, reps: Math.round(s.duration_seconds), hecha: true };
  }
  if (!finito(s.reps) || s.reps <= 0) return null;
  const kg = finito(s.weight_kg) ? redondearKg(s.weight_kg) : ej?.corporal ? 0 : null;
  return { kg, reps: Math.round(s.reps), hecha: true };
}

/** Valor más repetido (empate: el que aparece antes). */
function moda(valores: number[]): number | undefined {
  const cuenta = new Map<number, number>();
  for (const v of valores) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
  let mejor: number | undefined;
  for (const [v, n] of cuenta) if (mejor === undefined || n > cuenta.get(mejor)!) mejor = v;
  return mejor;
}

const acotar = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));

/**
 * Rutinas de Hevy → rutinas de la app. Series = nº de series (sin calentamiento) y reps
 * objetivo = las más repetidas (en los de tiempo, los segundos), dentro de los límites de la app
 * (1–10 series, 1–50 reps).
 */
export function rutinasDeHevy(rutinas: RutinaHevy[], { mapa = PLANTILLAS_HEVY, omitidos }: OpcionesHevy = {}): Rutina[] {
  return rutinas.map((r) => {
    const ejercicios: Rutina['ejercicios'] = [];
    for (const ej of r.exercises ?? []) {
      const id = ejercicioApp(ej, mapa, omitidos);
      if (!id) continue;
      const series = (ej.sets ?? []).map((s) => serieApp(id, s)).filter((s): s is Serie => s !== null);
      if (!series.length) {
        omitidos?.push({ motivo: 'vacia', plantilla: ej.exercise_template_id, titulo: ej.title ?? id, series: 0 });
        continue;
      }
      ejercicios.push({ id, series: acotar(series.length, 1, 10), reps: acotar(moda(series.map((s) => s.reps!)) ?? 10, 1, 50) });
    }
    return { id: idHevy(r.id), nombre: r.title?.trim() || 'Rutina de Hevy', ejercicios };
  });
}

/**
 * Entrenos de Hevy → sesiones del historial, en orden cronológico, con todas las series hechas
 * y los récords recalculados. Los entrenos sin ninguna serie importable se descartan.
 */
export function sesionesDeHevy(entrenos: EntrenoHevy[], { mapa = PLANTILLAS_HEVY, omitidos }: OpcionesHevy = {}): Sesion[] {
  const sesiones: Sesion[] = [];
  for (const w of entrenos) {
    const inicio = Date.parse(w.start_time);
    if (!Number.isFinite(inicio) || inicio <= 0) continue;
    const fin = w.end_time ? Date.parse(w.end_time) : NaN;
    const ejercicios: EjercicioSesion[] = [];
    for (const ej of w.exercises ?? []) {
      const id = ejercicioApp(ej, mapa, omitidos);
      if (!id) continue;
      const series: Serie[] = [];
      for (const s of ej.sets ?? []) {
        const serie = serieApp(id, s);
        if (serie) series.push(serie);
        else omitidos?.push({ motivo: s.type === 'warmup' ? 'calentamiento' : 'vacia', plantilla: ej.exercise_template_id, titulo: ej.title ?? id, series: 1 });
      }
      if (series.length) ejercicios.push({ id, series });
    }
    if (!ejercicios.length) continue;
    sesiones.push({
      id: idHevy(w.id),
      nombre: w.title?.trim() || 'Entreno',
      rutinaId: w.routine_id ? idHevy(w.routine_id) : null,
      inicio,
      ...(Number.isFinite(fin) && fin >= inicio ? { fin } : {}),
      ejercicios,
    });
  }
  return recalcularRecords(sesiones);
}

/**
 * Ordena el historial por fecha y marca como récord cada serie cuyo 1RM estimado supera el mejor
 * de las sesiones anteriores (misma regla que `marcarSerie` en entreno.ts: la primera vez no
 * cuenta como récord y las series de una misma sesión se comparan con el historial previo).
 */
export function recalcularRecords(historial: Sesion[]): Sesion[] {
  const ordenado = [...historial].sort((a, b) => a.inicio - b.inicio);
  const mejor = new Map<string, number>();
  return ordenado.map((s) => {
    const ejercicios = s.ejercicios.map((ej) => {
      const marca = mejor.get(ej.id) ?? 0;
      return {
        ...ej,
        series: ej.series.map((x) => {
          const rm = x.hecha ? unoRM(x.kg ?? 0, x.reps ?? 0) : 0;
          return { ...x, record: x.hecha && marca > 0 && rm > marca };
        }),
      };
    });
    for (const ej of ejercicios)
      for (const x of ej.series)
        if (x.hecha) mejor.set(ej.id, Math.max(mejor.get(ej.id) ?? 0, unoRM(x.kg ?? 0, x.reps ?? 0)));
    return { ...s, ejercicios };
  });
}

/** Une el historial actual con el importado sin duplicar (mismo id: gana el importado) y recalcula récords. */
export function unirHistorial(actual: Sesion[], importado: Sesion[]): Sesion[] {
  const porId = new Map<string, Sesion>();
  for (const s of actual) porId.set(s.id, s);
  for (const s of importado) porId.set(s.id, s);
  return recalcularRecords([...porId.values()]);
}

/** Día de la semana con lunes = 0. */
const diaSemana = (ms: number) => (new Date(ms).getDay() + 6) % 7;

/**
 * Semana de entreno (7 días, lunes = 0; id de rutina o null) deducida de qué rutina se hace
 * cada día en las últimas `semanas` semanas. Cada rutina va a su día más frecuente; si dos
 * rutinas quieren el mismo día, se lo queda la que más veces lo usa y la otra pasa a su
 * siguiente día. En los empates gana el día con más entrenos en total y luego el más temprano.
 * Solo usa las rutinas de `rutinasValidas` si se pasa.
 */
export function semanaDeHevy(
  historial: Sesion[], { hoy = new Date(), semanas = 6, rutinasValidas }: { hoy?: Date; semanas?: number; rutinasValidas?: Iterable<string> } = {},
): (string | null)[] {
  const validas = rutinasValidas ? new Set(rutinasValidas) : null;
  const conRutina = historial.filter((s) => s.rutinaId && (!validas || validas.has(s.rutinaId)) && s.inicio <= hoy.getTime());
  const desde = hoy.getTime() - semanas * 7 * 86_400_000;
  const recientes = conRutina.filter((s) => s.inicio >= desde);
  const base = recientes.length ? recientes : conRutina;

  const cuenta = new Map<string, number[]>();
  const totalDia = Array<number>(7).fill(0);
  for (const s of base) {
    const d = diaSemana(s.inicio);
    const c = cuenta.get(s.rutinaId!) ?? Array<number>(7).fill(0);
    c[d]++;
    cuenta.set(s.rutinaId!, c);
    totalDia[d]++;
  }
  const opciones: { rutina: string; dia: number; n: number }[] = [];
  for (const [rutina, c] of cuenta) c.forEach((n, dia) => n && opciones.push({ rutina, dia, n }));
  opciones.sort((a, b) => b.n - a.n || totalDia[b.dia] - totalDia[a.dia] || a.dia - b.dia || a.rutina.localeCompare(b.rutina));

  const semana: (string | null)[] = Array(7).fill(null);
  const asignadas = new Set<string>();
  for (const o of opciones) {
    if (asignadas.has(o.rutina) || semana[o.dia] !== null) continue;
    semana[o.dia] = o.rutina;
    asignadas.add(o.rutina);
  }
  return semana;
}
