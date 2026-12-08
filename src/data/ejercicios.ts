export type Musculo =
  | 'Pecho'
  | 'Espalda'
  | 'Hombro'
  | 'Bíceps'
  | 'Tríceps'
  | 'Cuádriceps'
  | 'Femoral'
  | 'Glúteo'
  | 'Aductores'
  | 'Gemelo'
  | 'Core';

/** Orden en que se muestran los grupos musculares (biblioteca de ejercicios). */
export const MUSCULOS: Musculo[] = ['Pecho', 'Espalda', 'Hombro', 'Bíceps', 'Tríceps', 'Cuádriceps', 'Femoral', 'Glúteo', 'Aductores', 'Gemelo', 'Core'];

/**
 * Qué mide el ejercicio cuando no es peso × repeticiones. Hoy las series solo guardan kg y
 * reps, así que 'tiempo' significa «segundos en reps» (kg = lastre). 'distancia' queda para
 * cuando las series puedan guardar metros (p. ej. caminar); aún no hay ejercicios con ella.
 */
export type Medida = 'tiempo' | 'distancia';

export interface Ejercicio {
  id: string;
  nombre: string;
  musculo: Musculo;
  /** Descanso recomendado entre series, en segundos */
  descanso: number;
  /** Se hace sin pesas (kg = lastre extra) */
  corporal?: boolean;
  /** Ausente = peso × repeticiones */
  medida?: Medida;
}

const e = (id: string, nombre: string, musculo: Musculo, descanso: number, corporal = false, medida?: Medida): Ejercicio => ({
  id, nombre, musculo, descanso, corporal, ...(medida ? { medida } : {}),
});

export const EJERCICIOS: Ejercicio[] = [
  e('press-banca', 'Press de banca', 'Pecho', 150),
  e('press-inclinado-manc', 'Press inclinado con mancuernas', 'Pecho', 120),
  e('press-mancuernas', 'Press con mancuernas', 'Pecho', 120),
  e('aperturas', 'Aperturas con mancuernas', 'Pecho', 60),
  e('press-pecho-maquina', 'Press de pecho (máquina)', 'Pecho', 120),
  e('press-inclinado-maquina', 'Press de pecho inclinado (máquina)', 'Pecho', 90),
  e('mariposa-maquina', 'Mariposa (pec deck)', 'Pecho', 90),
  e('cruce-poleas', 'Cruce de poleas', 'Pecho', 60),
  e('fondos', 'Fondos en paralelas', 'Tríceps', 90, true),
  e('flexiones', 'Flexiones', 'Pecho', 60, true),
  e('press-declinado-manc', 'Press declinado con mancuernas', 'Pecho', 90),
  e('aperturas-polea-baja', 'Aperturas en polea baja', 'Pecho', 60),

  e('dominadas', 'Dominadas', 'Espalda', 120, true),
  e('jalon', 'Jalón al pecho', 'Espalda', 90),
  e('jalon-maquina', 'Jalón al pecho (máquina)', 'Espalda', 120),
  e('remo-sentado-maquina', 'Remo sentado (máquina)', 'Espalda', 90),
  e('remo-barra', 'Remo con barra', 'Espalda', 120),
  e('remo-mancuerna', 'Remo con mancuerna', 'Espalda', 90),
  e('remo-polea', 'Remo en polea baja', 'Espalda', 90),
  e('jalon-agarre-estrecho', 'Jalón con agarre estrecho', 'Espalda', 90),
  e('pullover-polea', 'Pullover en polea', 'Espalda', 60),
  e('remo-pecho-apoyado', 'Remo con pecho apoyado (mancuernas)', 'Espalda', 90),
  e('dominadas-asistidas', 'Dominadas asistidas (máquina)', 'Espalda', 90),
  e('face-pull', 'Face pull', 'Hombro', 60),
  e('peso-muerto', 'Peso muerto', 'Femoral', 180),

  e('press-militar', 'Press militar', 'Hombro', 120),
  e('press-hombro-manc', 'Press de hombro con mancuernas', 'Hombro', 90),
  e('elevaciones-laterales', 'Elevaciones laterales', 'Hombro', 60),
  e('pajaros', 'Pájaros', 'Hombro', 60),
  e('press-hombro-maquina', 'Press de hombros sentado (máquina)', 'Hombro', 90),
  e('elevacion-lateral-maquina', 'Elevación lateral (máquina)', 'Hombro', 90),
  e('vuelos-posteriores-maquina', 'Vuelos posteriores (máquina)', 'Hombro', 90),
  e('elevacion-lateral-polea', 'Elevación lateral en polea', 'Hombro', 60),
  e('pajaros-polea', 'Pájaros en polea', 'Hombro', 60),

  e('curl-barra', 'Curl con barra', 'Bíceps', 60),
  e('curl-mancuernas', 'Curl con mancuernas', 'Bíceps', 60),
  e('curl-martillo', 'Curl martillo', 'Bíceps', 60),
  e('curl-biceps-maquina', 'Curl de bíceps (máquina)', 'Bíceps', 90),
  e('curl-biceps-polea', 'Curl de bíceps (polea)', 'Bíceps', 60),
  e('curl-predicador', 'Curl predicador', 'Bíceps', 60),
  e('extension-polea', 'Extensión de tríceps en polea', 'Tríceps', 60),
  e('press-frances', 'Press francés', 'Tríceps', 60),
  e('jalon-triceps-cuerda', 'Jalón de tríceps con cuerda', 'Tríceps', 60),
  e('extension-triceps-manc', 'Extensión de tríceps sobre la cabeza (mancuerna)', 'Tríceps', 60),
  e('fondos-maquina', 'Fondos en máquina', 'Tríceps', 90),
  e('patada-triceps', 'Patada de tríceps', 'Tríceps', 60),

  e('sentadilla', 'Sentadilla', 'Cuádriceps', 180),
  e('sentadilla-frontal', 'Sentadilla frontal', 'Cuádriceps', 150),
  e('sentadilla-hack', 'Sentadilla hack (máquina)', 'Cuádriceps', 120),
  e('sentadilla-goblet', 'Sentadilla goblet', 'Cuádriceps', 90),
  e('subida-cajon', 'Subida al cajón (mancuernas)', 'Cuádriceps', 90),
  e('prensa', 'Prensa', 'Cuádriceps', 120),
  e('prensa-horizontal', 'Press de piernas sentado (máquina)', 'Cuádriceps', 120),
  e('sentadilla-split-manc', 'Sentadilla split (mancuerna)', 'Cuádriceps', 90),
  e('zancadas', 'Zancadas', 'Cuádriceps', 90),
  e('sentadilla-bulgara', 'Sentadilla búlgara', 'Cuádriceps', 90),
  e('extension-cuadriceps', 'Extensión de cuádriceps', 'Cuádriceps', 60),
  e('peso-muerto-rumano', 'Peso muerto rumano', 'Femoral', 120),
  e('peso-muerto-rumano-manc', 'Peso muerto rumano (mancuerna)', 'Femoral', 60),
  e('peso-muerto-piernas-estiradas', 'Peso muerto piernas estiradas', 'Femoral', 60),
  e('curl-femoral', 'Curl femoral', 'Femoral', 60),
  e('curl-femoral-sentado', 'Curl femoral sentado (máquina)', 'Femoral', 60),
  e('buenos-dias', 'Buenos días con barra', 'Femoral', 90),
  e('hiperextensiones', 'Hiperextensiones', 'Femoral', 60, true),
  e('hip-thrust', 'Hip thrust', 'Glúteo', 120),
  e('hip-thrust-maquina', 'Empuje de cadera (máquina)', 'Glúteo', 120),
  e('abduccion-cadera-maquina', 'Abducción de cadera (máquina)', 'Glúteo', 90),
  e('puente-gluteo', 'Puente de glúteo', 'Glúteo', 90),
  e('patada-gluteo-polea', 'Patada de glúteo en polea', 'Glúteo', 60),
  e('abduccion-polea', 'Abducción de cadera en polea', 'Glúteo', 60),
  e('aduccion-cadera-maquina', 'Aducción de cadera (máquina)', 'Aductores', 90),
  e('aduccion-polea', 'Aducción de cadera en polea', 'Aductores', 60),
  e('sentadilla-sumo', 'Sentadilla sumo (mancuerna)', 'Aductores', 90),
  e('gemelos', 'Elevación de gemelos', 'Gemelo', 60),
  e('extension-gemelos-maquina', 'Extensión de pantorrilla (máquina)', 'Gemelo', 120),
  e('gemelos-sentado', 'Gemelos sentado (máquina)', 'Gemelo', 60),
  e('gemelos-prensa', 'Gemelos en prensa', 'Gemelo', 60),

  e('plancha', 'Plancha (segundos en reps)', 'Core', 60, true, 'tiempo'),
  e('rueda', 'Rueda abdominal', 'Core', 60, true),
  e('elevacion-piernas', 'Elevación de piernas colgado', 'Core', 60, true),
  e('plancha-lateral', 'Plancha lateral (segundos en reps)', 'Core', 45, true, 'tiempo'),
  e('crunch-polea', 'Crunch en polea', 'Core', 60),
  e('crunch-maquina', 'Crunch en máquina', 'Core', 60),
  e('press-pallof', 'Press Pallof', 'Core', 45),
  e('bicho-muerto', 'Bicho muerto', 'Core', 45, true),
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
