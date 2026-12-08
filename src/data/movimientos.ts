// Cómo se mueve cada ejercicio: patrón de movimiento y material. Sirve para proponer
// sustitutos («si no puedes hacer X, haz Y, que trabaja lo mismo») y para elegir el salto de
// peso por defecto. Una prueba comprueba que todos los ejercicios de la biblioteca están aquí.

export type Equipo = 'barra' | 'mancuerna' | 'maquina' | 'polea' | 'corporal';

export type Patron =
  | 'empuje-horizontal'
  | 'empuje-inclinado'
  | 'aperturas'
  | 'empuje-vertical'
  | 'elevacion-lateral'
  | 'deltoide-posterior'
  | 'tiron-vertical'
  | 'tiron-horizontal'
  | 'pullover'
  | 'curl-biceps'
  | 'extension-triceps'
  | 'sentadilla'
  | 'unilateral-pierna'
  | 'extension-rodilla'
  | 'bisagra'
  | 'flexion-rodilla'
  | 'empuje-cadera'
  | 'abduccion'
  | 'aduccion'
  | 'gemelo'
  | 'core-estabilidad'
  | 'core-flexion';

export interface Movimiento {
  patron: Patron;
  equipo: Equipo;
  /** Ejercicio de una sola articulación (series algo más largas, saltos de peso pequeños). */
  aislamiento?: boolean;
}

const m = (patron: Patron, equipo: Equipo, aislamiento = false): Movimiento =>
  (aislamiento ? { patron, equipo, aislamiento } : { patron, equipo });

export const MOVIMIENTOS: Record<string, Movimiento> = {
  // Pecho
  'press-banca': m('empuje-horizontal', 'barra'),
  'press-mancuernas': m('empuje-horizontal', 'mancuerna'),
  'press-pecho-maquina': m('empuje-horizontal', 'maquina'),
  'flexiones': m('empuje-horizontal', 'corporal'),
  'press-declinado-manc': m('empuje-horizontal', 'mancuerna'),
  'press-inclinado-manc': m('empuje-inclinado', 'mancuerna'),
  'press-inclinado-maquina': m('empuje-inclinado', 'maquina'),
  'aperturas': m('aperturas', 'mancuerna', true),
  'mariposa-maquina': m('aperturas', 'maquina', true),
  'cruce-poleas': m('aperturas', 'polea', true),
  'aperturas-polea-baja': m('aperturas', 'polea', true),
  // Espalda
  'dominadas': m('tiron-vertical', 'corporal'),
  'dominadas-asistidas': m('tiron-vertical', 'maquina'),
  'jalon': m('tiron-vertical', 'polea'),
  'jalon-maquina': m('tiron-vertical', 'maquina'),
  'jalon-agarre-estrecho': m('tiron-vertical', 'polea'),
  'remo-sentado-maquina': m('tiron-horizontal', 'maquina'),
  'remo-barra': m('tiron-horizontal', 'barra'),
  'remo-mancuerna': m('tiron-horizontal', 'mancuerna'),
  'remo-pecho-apoyado': m('tiron-horizontal', 'mancuerna'),
  'remo-polea': m('tiron-horizontal', 'polea'),
  'pullover-polea': m('pullover', 'polea', true),
  // Hombro
  'press-militar': m('empuje-vertical', 'barra'),
  'press-hombro-manc': m('empuje-vertical', 'mancuerna'),
  'press-hombro-maquina': m('empuje-vertical', 'maquina'),
  'elevaciones-laterales': m('elevacion-lateral', 'mancuerna', true),
  'elevacion-lateral-maquina': m('elevacion-lateral', 'maquina', true),
  'elevacion-lateral-polea': m('elevacion-lateral', 'polea', true),
  'pajaros': m('deltoide-posterior', 'mancuerna', true),
  'vuelos-posteriores-maquina': m('deltoide-posterior', 'maquina', true),
  'pajaros-polea': m('deltoide-posterior', 'polea', true),
  'face-pull': m('deltoide-posterior', 'polea', true),
  // Brazos
  'curl-barra': m('curl-biceps', 'barra', true),
  'curl-mancuernas': m('curl-biceps', 'mancuerna', true),
  'curl-martillo': m('curl-biceps', 'mancuerna', true),
  'curl-biceps-maquina': m('curl-biceps', 'maquina', true),
  'curl-biceps-polea': m('curl-biceps', 'polea', true),
  'curl-predicador': m('curl-biceps', 'barra', true),
  'extension-polea': m('extension-triceps', 'polea', true),
  'jalon-triceps-cuerda': m('extension-triceps', 'polea', true),
  'press-frances': m('extension-triceps', 'barra', true),
  'extension-triceps-manc': m('extension-triceps', 'mancuerna', true),
  'patada-triceps': m('extension-triceps', 'mancuerna', true),
  'fondos': m('extension-triceps', 'corporal'),
  'fondos-maquina': m('extension-triceps', 'maquina'),
  // Pierna
  'sentadilla': m('sentadilla', 'barra'),
  'sentadilla-frontal': m('sentadilla', 'barra'),
  'sentadilla-hack': m('sentadilla', 'maquina'),
  'sentadilla-goblet': m('sentadilla', 'mancuerna'),
  'prensa': m('sentadilla', 'maquina'),
  'prensa-horizontal': m('sentadilla', 'maquina'),
  'zancadas': m('unilateral-pierna', 'mancuerna'),
  'sentadilla-bulgara': m('unilateral-pierna', 'mancuerna'),
  'sentadilla-split-manc': m('unilateral-pierna', 'mancuerna'),
  'subida-cajon': m('unilateral-pierna', 'mancuerna'),
  'extension-cuadriceps': m('extension-rodilla', 'maquina', true),
  'peso-muerto': m('bisagra', 'barra'),
  'peso-muerto-rumano': m('bisagra', 'barra'),
  'peso-muerto-rumano-manc': m('bisagra', 'mancuerna'),
  'peso-muerto-piernas-estiradas': m('bisagra', 'barra'),
  'buenos-dias': m('bisagra', 'barra'),
  'hiperextensiones': m('bisagra', 'corporal'),
  'curl-femoral': m('flexion-rodilla', 'maquina', true),
  'curl-femoral-sentado': m('flexion-rodilla', 'maquina', true),
  'hip-thrust': m('empuje-cadera', 'barra'),
  'hip-thrust-maquina': m('empuje-cadera', 'maquina'),
  'puente-gluteo': m('empuje-cadera', 'corporal'),
  'patada-gluteo-polea': m('empuje-cadera', 'polea', true),
  'abduccion-cadera-maquina': m('abduccion', 'maquina', true),
  'abduccion-polea': m('abduccion', 'polea', true),
  'aduccion-cadera-maquina': m('aduccion', 'maquina', true),
  'aduccion-polea': m('aduccion', 'polea', true),
  'sentadilla-sumo': m('aduccion', 'mancuerna'),
  'gemelos': m('gemelo', 'corporal', true),
  'extension-gemelos-maquina': m('gemelo', 'maquina', true),
  'gemelos-sentado': m('gemelo', 'maquina', true),
  'gemelos-prensa': m('gemelo', 'maquina', true),
  // Core
  'plancha': m('core-estabilidad', 'corporal'),
  'plancha-lateral': m('core-estabilidad', 'corporal'),
  'press-pallof': m('core-estabilidad', 'polea'),
  'bicho-muerto': m('core-estabilidad', 'corporal'),
  'rueda': m('core-flexion', 'corporal'),
  'elevacion-piernas': m('core-flexion', 'corporal'),
  'crunch-polea': m('core-flexion', 'polea'),
  'crunch-maquina': m('core-flexion', 'maquina'),
};

/** Patrones que trabajan casi lo mismo: segunda opción cuando no hay del mismo patrón. */
export const AFINES: Record<Patron, Patron[]> = {
  'empuje-horizontal': ['empuje-inclinado'],
  'empuje-inclinado': ['empuje-horizontal'],
  'aperturas': ['empuje-horizontal', 'empuje-inclinado'],
  'empuje-vertical': ['elevacion-lateral'],
  'elevacion-lateral': ['empuje-vertical'],
  'deltoide-posterior': ['tiron-horizontal'],
  'tiron-vertical': ['pullover', 'tiron-horizontal'],
  'tiron-horizontal': ['tiron-vertical'],
  'pullover': ['tiron-vertical'],
  'curl-biceps': [],
  'extension-triceps': [],
  'sentadilla': ['unilateral-pierna'],
  'unilateral-pierna': ['sentadilla'],
  'extension-rodilla': ['sentadilla', 'unilateral-pierna'],
  'bisagra': ['flexion-rodilla', 'empuje-cadera'],
  'flexion-rodilla': ['bisagra'],
  'empuje-cadera': ['bisagra'],
  'abduccion': ['empuje-cadera'],
  'aduccion': [],
  'gemelo': [],
  'core-estabilidad': ['core-flexion'],
  'core-flexion': ['core-estabilidad'],
};

export const NOMBRE_EQUIPO: Record<Equipo, string> = {
  barra: 'con barra',
  mancuerna: 'con mancuernas',
  maquina: 'en máquina',
  polea: 'en polea',
  corporal: 'sin material',
};

/** Qué es un patrón, en palabras («Mismo movimiento: …»). */
export const NOMBRE_PATRON: Record<Patron, string> = {
  'empuje-horizontal': 'empuje de pecho',
  'empuje-inclinado': 'empuje inclinado',
  'aperturas': 'aperturas de pecho',
  'empuje-vertical': 'press de hombro',
  'elevacion-lateral': 'elevación lateral',
  'deltoide-posterior': 'hombro posterior',
  'tiron-vertical': 'tirón vertical',
  'tiron-horizontal': 'remo',
  'pullover': 'pullover',
  'curl-biceps': 'curl de bíceps',
  'extension-triceps': 'extensión de tríceps',
  'sentadilla': 'sentadilla o prensa',
  'unilateral-pierna': 'pierna a una pierna',
  'extension-rodilla': 'extensión de rodilla',
  'bisagra': 'bisagra de cadera',
  'flexion-rodilla': 'curl femoral',
  'empuje-cadera': 'empuje de cadera',
  'abduccion': 'abducción',
  'aduccion': 'aducción',
  'gemelo': 'gemelo',
  'core-estabilidad': 'estabilidad del core',
  'core-flexion': 'flexión del core',
};
