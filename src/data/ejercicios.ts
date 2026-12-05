export type Musculo =
  | 'Pecho'
  | 'Espalda'
  | 'Hombro'
  | 'Bíceps'
  | 'Tríceps'
  | 'Cuádriceps'
  | 'Femoral'
  | 'Glúteo'
  | 'Gemelo'
  | 'Core';

/** Orden en que se muestran los grupos musculares (biblioteca de ejercicios). */
export const MUSCULOS: Musculo[] = ['Pecho', 'Espalda', 'Hombro', 'Bíceps', 'Tríceps', 'Cuádriceps', 'Femoral', 'Glúteo', 'Gemelo', 'Core'];

export interface Ejercicio {
  id: string;
  nombre: string;
  musculo: Musculo;
  /** Descanso recomendado entre series, en segundos */
  descanso: number;
  /** Se hace con el peso del cuerpo (kg = lastre extra) */
  corporal?: boolean;
}

const e = (id: string, nombre: string, musculo: Musculo, descanso: number, corporal = false): Ejercicio => ({
  id, nombre, musculo, descanso, corporal,
});

export const EJERCICIOS: Ejercicio[] = [
  e('press-banca', 'Press de banca', 'Pecho', 150),
  e('press-inclinado-manc', 'Press inclinado con mancuernas', 'Pecho', 120),
  e('press-mancuernas', 'Press con mancuernas', 'Pecho', 120),
  e('aperturas', 'Aperturas con mancuernas', 'Pecho', 60),
  e('cruce-poleas', 'Cruce de poleas', 'Pecho', 60),
  e('fondos', 'Fondos en paralelas', 'Tríceps', 90, true),
  e('flexiones', 'Flexiones', 'Pecho', 60, true),

  e('dominadas', 'Dominadas', 'Espalda', 120, true),
  e('jalon', 'Jalón al pecho', 'Espalda', 90),
  e('remo-barra', 'Remo con barra', 'Espalda', 120),
  e('remo-mancuerna', 'Remo con mancuerna', 'Espalda', 90),
  e('remo-polea', 'Remo en polea baja', 'Espalda', 90),
  e('face-pull', 'Face pull', 'Hombro', 60),
  e('peso-muerto', 'Peso muerto', 'Femoral', 180),

  e('press-militar', 'Press militar', 'Hombro', 120),
  e('press-hombro-manc', 'Press de hombro con mancuernas', 'Hombro', 90),
  e('elevaciones-laterales', 'Elevaciones laterales', 'Hombro', 60),
  e('pajaros', 'Pájaros', 'Hombro', 60),

  e('curl-barra', 'Curl con barra', 'Bíceps', 60),
  e('curl-mancuernas', 'Curl con mancuernas', 'Bíceps', 60),
  e('curl-martillo', 'Curl martillo', 'Bíceps', 60),
  e('extension-polea', 'Extensión de tríceps en polea', 'Tríceps', 60),
  e('press-frances', 'Press francés', 'Tríceps', 60),

  e('sentadilla', 'Sentadilla', 'Cuádriceps', 180),
  e('sentadilla-frontal', 'Sentadilla frontal', 'Cuádriceps', 150),
  e('prensa', 'Prensa', 'Cuádriceps', 120),
  e('zancadas', 'Zancadas', 'Cuádriceps', 90),
  e('sentadilla-bulgara', 'Sentadilla búlgara', 'Cuádriceps', 90),
  e('extension-cuadriceps', 'Extensión de cuádriceps', 'Cuádriceps', 60),
  e('peso-muerto-rumano', 'Peso muerto rumano', 'Femoral', 120),
  e('curl-femoral', 'Curl femoral', 'Femoral', 60),
  e('hip-thrust', 'Hip thrust', 'Glúteo', 120),
  e('gemelos', 'Elevación de gemelos', 'Gemelo', 60),

  e('plancha', 'Plancha (segundos en reps)', 'Core', 60, true),
  e('rueda', 'Rueda abdominal', 'Core', 60, true),
  e('elevacion-piernas', 'Elevación de piernas colgado', 'Core', 60, true),
];

export const EJERCICIOS_POR_ID: Record<string, Ejercicio> = Object.fromEntries(EJERCICIOS.map((x) => [x.id, x]));

export interface Rutina {
  id: string;
  nombre: string;
  /** [id de ejercicio, nº de series, repeticiones objetivo] */
  ejercicios: { id: string; series: number; reps: number }[];
}

const s = (id: string, series: number, reps: number) => ({ id, series, reps });

export const RUTINAS_INICIALES: Rutina[] = [
  { id: 'empuje', nombre: 'Empuje', ejercicios: [s('press-banca', 4, 8), s('press-militar', 3, 10), s('fondos', 3, 12), s('elevaciones-laterales', 3, 15)] },
  { id: 'tiron', nombre: 'Tirón', ejercicios: [s('dominadas', 3, 8), s('remo-barra', 4, 8), s('face-pull', 3, 15), s('curl-mancuernas', 3, 10)] },
  { id: 'pierna', nombre: 'Pierna', ejercicios: [s('sentadilla', 4, 6), s('peso-muerto-rumano', 3, 8), s('prensa', 3, 10), s('gemelos', 3, 15)] },
  { id: 'completo', nombre: 'Cuerpo completo', ejercicios: [s('peso-muerto', 3, 5), s('press-inclinado-manc', 3, 10), s('remo-mancuerna', 3, 10), s('zancadas', 3, 10)] },
];

/** Rutina de cada día de la semana (0 = lunes); null = descanso. */
export const SEMANA_INICIAL: (string | null)[] = ['empuje', null, 'tiron', null, 'pierna', 'completo', null];
