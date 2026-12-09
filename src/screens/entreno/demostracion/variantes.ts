// Animación de cada ejercicio: por id, si tiene una propia; si no, por patrón y material
// (`patron:equipo`), y si no, por patrón (src/data/movimientos.ts).
import { MOVIMIENTOS } from '../../../data/movimientos.ts';
import { SUELO, type Forma, type P, type Variante } from './figura.ts';

const S = SUELO - 4; // altura del tobillo con el pie en el suelo

// ---- Aparatos ----
const rect = (x: number, y: number, w: number, h: number, r = 3): Forma => ({ t: 'rect', x, y, w, h, r, c: 'aparato' });
const linea = (a: P, b: P, w = 6): Forma => ({ t: 'linea', a, b, w, c: 'aparato' });
/** Banco plano a la altura `y` entre x1 y x2. */
const banco = (x1: number, x2: number, y: number): Forma[] =>
  [rect(x1, y, x2 - x1, 7), linea([x1 + 8, y + 7], [x1 + 8, SUELO], 4), linea([x2 - 8, y + 7], [x2 - 8, SUELO], 4)];
/** Asiento con respaldo recto (de lado). */
const asiento = (x: number, y: number, ancho = 40, respaldo = 58): Forma[] =>
  [rect(x, y, ancho, 7), rect(x - 8, y - respaldo + 7, 8, respaldo), linea([x + ancho / 2, y + 7], [x + ancho / 2, SUELO], 4)];
/** Asiento visto de frente. */
const asientoFrente = (y: number): Forma[] => [rect(70, y, 60, 7), linea([100, y + 7], [100, SUELO], 4)];

const lado = (v: Omit<Extract<Variante, { vista: 'lado' }>, 'vista'>): Variante => ({ vista: 'lado', ...v });
const frente = (v: Omit<Extract<Variante, { vista: 'frente' }>, 'vista'>): Variante => ({ vista: 'frente', ...v });

// ---- Posturas reutilizables ----
/** De pie, de lado, con la cadera en x. */
const dePie = (x = 96) => ({ c: [x, 113] as P, t: 180, pie: [x + 2, S] as P });
/** Tumbado boca arriba en un banco (cabeza a la izquierda). */
const tumbadoBanco = { c: [118, 134] as P, t: 270, pie: [150, S] as P };
/** Sentado de lado en un asiento con respaldo. */
const sentado = { c: [84, 145] as P, t: 180, pie: [124, S] as P };

const V: Record<string, Variante> = {
  // ---------------- Pecho
  'empuje-horizontal': lado({
    a: { ...tumbadoBanco, mano: [80, 82] }, b: { ...tumbadoBanco, mano: [90, 114] },
    rodilla: -1, codo: -1, aparato: banco(40, 136, 140), objeto: { tipo: 'disco', r: 11 },
  }),
  'empuje-horizontal:maquina': lado({
    a: { ...sentado, mano: [104, 100] }, b: { ...sentado, mano: [134, 100] },
    rodilla: -1, codo: 1, aparato: asiento(76, 149), objeto: { tipo: 'agarre' },
  }),
  'empuje-horizontal:corporal': lado({
    a: { c: [103, 151], t: 117, mano: [143, S + 2], pie: [40, S - 6], pa: 10 },
    b: { c: [110, 172], t: 97, mano: [143, S + 2], pie: [40, S - 6], pa: 10 },
    codo: -1, ritmo: 2.6,
  }),
  'empuje-inclinado': lado({
    a: { c: [100, 146], t: 215, mano: [100, 62], pie: [140, S] },
    b: { c: [100, 146], t: 215, mano: [88, 98], pie: [140, S] },
    rodilla: -1, codo: -1, aparato: [linea([102, 152], [62, 95], 8), rect(94, 150, 34, 7), linea([110, 157], [110, SUELO], 4)],
    objeto: { tipo: 'mancuerna' },
  }),
  'empuje-inclinado:maquina': lado({
    a: { ...sentado, mano: [102, 98] }, b: { ...sentado, mano: [128, 76] },
    rodilla: -1, codo: 1, aparato: asiento(76, 149), objeto: { tipo: 'agarre' },
  }),
  'aperturas': frente({
    a: { c: [100, 140], mano: [160, 100], pie: [116, S], fm: 0.4 },
    b: { c: [100, 140], mano: [106, 100], pie: [116, S], fm: 0.4 },
    codo: -1, aparato: asientoFrente(144), objeto: { tipo: 'mancuerna' },
  }),
  'aperturas:maquina': frente({
    a: { c: [100, 140], mano: [160, 98], pie: [116, S], fm: 0.4 },
    b: { c: [100, 140], mano: [107, 100], pie: [116, S], fm: 0.4 },
    codo: -1, aparato: asientoFrente(144), objeto: { tipo: 'agarre' },
  }),
  'aperturas:polea': frente({
    a: { c: [100, 113], mano: [160, 64], pie: [114, S] },
    b: { c: [100, 113], mano: [106, 112], pie: [114, S] },
    codo: -1, cable: [192, 24], aparato: [linea([192, 14], [192, SUELO], 4), linea([8, 14], [8, SUELO], 4)],
    objeto: { tipo: 'agarre' },
  }),

  // ---------------- Hombro
  'empuje-vertical': frente({
    a: { c: [100, 140], mano: [132, 84], pie: [116, S], fm: 0.4 },
    b: { c: [100, 140], mano: [120, 42], pie: [116, S], fm: 0.4 },
    codo: 1, aparato: asientoFrente(144), objeto: { tipo: 'barra' },
  }),
  'empuje-vertical:mancuerna': frente({
    a: { c: [100, 140], mano: [134, 84], pie: [116, S], fm: 0.4 },
    b: { c: [100, 140], mano: [120, 42], pie: [116, S], fm: 0.4 },
    codo: 1, aparato: asientoFrente(144), objeto: { tipo: 'mancuerna' },
  }),
  'empuje-vertical:maquina': frente({
    a: { c: [100, 140], mano: [134, 84], pie: [116, S], fm: 0.4 },
    b: { c: [100, 140], mano: [122, 44], pie: [116, S], fm: 0.4 },
    codo: 1, aparato: asientoFrente(144), objeto: { tipo: 'agarre' },
  }),
  'elevacion-lateral': frente({
    a: { c: [100, 113], mano: [122, 118], pie: [110, S] },
    b: { c: [100, 113], mano: [164, 70], pie: [110, S] },
    codo: -1, objeto: { tipo: 'mancuerna' },
  }),
  'elevacion-lateral:maquina': frente({
    a: { c: [100, 140], mano: [124, 140], pie: [116, S], fm: 0.4 },
    b: { c: [100, 140], mano: [164, 96], pie: [116, S], fm: 0.4 },
    codo: -1, aparato: asientoFrente(144), objeto: { tipo: 'almohadilla' },
  }),
  'elevacion-lateral:polea': frente({
    a: { c: [100, 113], mano: [122, 118], pie: [110, S] },
    b: { c: [100, 113], mano: [164, 70], pie: [110, S] },
    codo: -1, cable: [40, SUELO - 4], aparato: [linea([40, 40], [40, SUELO], 4)], objeto: { tipo: 'agarre' },
  }),
  'deltoide-posterior': frente({
    a: { c: [100, 140], mano: [107, 100], pie: [116, S], fm: 0.4 },
    b: { c: [100, 140], mano: [162, 98], pie: [116, S], fm: 0.4 },
    codo: -1, aparato: asientoFrente(144), objeto: { tipo: 'mancuerna' },
  }),
  'deltoide-posterior:maquina': frente({
    a: { c: [100, 140], mano: [107, 100], pie: [116, S], fm: 0.4 },
    b: { c: [100, 140], mano: [162, 98], pie: [116, S], fm: 0.4 },
    codo: -1, aparato: asientoFrente(144), objeto: { tipo: 'agarre' },
  }),
  'deltoide-posterior:polea': frente({
    a: { c: [100, 113], mano: [96, 66], pie: [110, S] },
    b: { c: [100, 113], mano: [164, 66], pie: [110, S] },
    codo: -1, cable: [8, 66], aparato: [linea([8, 14], [8, SUELO], 4)], objeto: { tipo: 'agarre' },
  }),
  'face-pull': lado({
    a: { ...dePie(80), mano: [146, 62] }, b: { ...dePie(80), mano: [104, 52] },
    codo: 1, cable: [192, 60], aparato: [linea([192, 14], [192, SUELO], 4)], objeto: { tipo: 'agarre' },
  }),

  // ---------------- Espalda
  'tiron-vertical': frente({
    a: { c: [100, 140], mano: [142, 22], pie: [116, S], fm: 0.4 },
    b: { c: [100, 140], mano: [132, 82], pie: [116, S], fm: 0.4 },
    codo: -1, cable: [100, 4], aparato: asientoFrente(144), objeto: { tipo: 'barra' },
  }),
  'tiron-vertical:maquina': frente({
    a: { c: [100, 140], mano: [140, 24], pie: [116, S], fm: 0.4 },
    b: { c: [100, 140], mano: [132, 84], pie: [116, S], fm: 0.4 },
    codo: -1, aparato: asientoFrente(144), objeto: { tipo: 'agarre' },
  }),
  'tiron-vertical:corporal': frente({
    a: { c: [100, 126], mano: [130, 22], pie: [106, 196] },
    b: { c: [100, 92], mano: [130, 22], pie: [106, 162] },
    codo: -1, sinSuelo: true, aparato: [linea([40, 22], [160, 22], 6)], ritmo: 3,
  }),
  'tiron-horizontal': lado({
    a: { c: [92, 110], t: 112, mano: [138, 142], pie: [100, S] },
    b: { c: [92, 110], t: 112, mano: [116, 118], pie: [100, S] },
    codo: 1, rodilla: -1, objeto: { tipo: 'disco', r: 12 },
  }),
  'tiron-horizontal:mancuerna': lado({
    a: { c: [92, 110], t: 112, mano: [138, 142], pie: [100, S] },
    b: { c: [92, 110], t: 112, mano: [114, 118], pie: [100, S] },
    codo: 1, rodilla: -1, objeto: { tipo: 'mancuerna' },
  }),
  'tiron-horizontal:polea': lado({
    a: { c: [76, 146], t: 170, mano: [130, 104], pie: [130, 168] },
    b: { c: [76, 146], t: 186, mano: [92, 116], pie: [130, 168] },
    codo: 1, rodilla: -1, cable: [192, 112], aparato: [rect(56, 150, 40, 7), linea([76, 157], [76, SUELO], 4), linea([138, 150], [138, SUELO], 5)],
    objeto: { tipo: 'agarre' },
  }),
  'tiron-horizontal:maquina': lado({
    a: { c: [76, 146], t: 176, mano: [130, 104], pie: [118, S] },
    b: { c: [76, 146], t: 182, mano: [94, 112], pie: [118, S] },
    rodilla: -1, codo: 1, aparato: [rect(56, 150, 40, 7), linea([76, 157], [76, SUELO], 4), rect(110, 84, 8, 40)],
    objeto: { tipo: 'agarre' },
  }),
  'pullover': lado({
    a: { ...dePie(84), t: 168, mano: [140, 40] }, b: { ...dePie(84), t: 168, mano: [112, 124] },
    codo: 1, cable: [192, 18], aparato: [linea([192, 10], [192, SUELO], 4)], objeto: { tipo: 'agarre' },
  }),

  // ---------------- Brazos
  'curl-biceps': lado({
    a: { ...dePie(), mano: [104, 118] }, b: { ...dePie(), mano: [116, 74] },
    codo: -1, objeto: { tipo: 'disco', r: 10, d: [4, 0] },
  }),
  'curl-biceps:mancuerna': lado({
    a: { ...dePie(), mano: [102, 118] }, b: { ...dePie(), mano: [114, 72] },
    codo: -1, objeto: { tipo: 'mancuerna' },
  }),
  'curl-biceps:polea': lado({
    a: { ...dePie(), mano: [104, 118] }, b: { ...dePie(), mano: [116, 72] },
    codo: -1, cable: [150, SUELO - 2], objeto: { tipo: 'agarre' },
  }),
  'curl-biceps:maquina': lado({
    a: { ...sentado, mano: [146, 136] }, b: { ...sentado, mano: [112, 82] },
    rodilla: -1, codo: 1, aparato: [rect(64, 149, 40, 7), linea([84, 156], [84, SUELO], 4), linea([104, 106], [130, 128], 8), linea([124, 128], [124, SUELO], 4)],
    objeto: { tipo: 'agarre' },
  }),
  'extension-triceps': lado({
    a: { ...dePie(90), mano: [116, 90] }, b: { ...dePie(90), mano: [104, 120] },
    codo: -1, cable: [124, 6], aparato: [linea([124, 2], [190, 2], 4), linea([190, 2], [190, SUELO], 4)], objeto: { tipo: 'agarre' },
  }),
  'extension-triceps:barra': lado({
    a: { ...tumbadoBanco, mano: [62, 104] }, b: { ...tumbadoBanco, mano: [72, 82] },
    rodilla: -1, codo: 1, aparato: banco(40, 136, 140), objeto: { tipo: 'disco', r: 10 },
  }),
  'extension-triceps:mancuerna': lado({
    a: { ...dePie(), mano: [82, 48] }, b: { ...dePie(), mano: [100, 16] },
    codo: 1, objeto: { tipo: 'mancuerna' },
  }),
  'extension-triceps:corporal': frente({
    a: { c: [100, 120], mano: [128, 118], pie: [109, 190] },
    b: { c: [100, 144], mano: [128, 118], pie: [109, 214] },
    codo: 1, sinSuelo: true, aparato: [linea([128, 118], [128, 196], 5), linea([72, 118], [72, 196], 5), linea([118, 118], [140, 118], 6), linea([60, 118], [82, 118], 6)],
  }),
  'extension-triceps:maquina': lado({
    a: { ...sentado, mano: [104, 106] }, b: { ...sentado, mano: [100, 140] },
    rodilla: -1, codo: -1, aparato: asiento(76, 149), objeto: { tipo: 'agarre' },
  }),

  // ---------------- Pierna
  'sentadilla': lado({
    a: { c: [96, 113], t: 180, mano: [94, 66], pie: [100, S] },
    b: { c: [80, 146], t: 142, mano: [104, 106], pie: [100, S] },
    codo: 1, rodilla: -1, objeto: { tipo: 'disco', en: 'hombro', r: 12, d: [-6, 0] }, ritmo: 3,
  }),
  'sentadilla:mancuerna': lado({
    a: { c: [96, 113], t: 180, mano: [110, 82], pie: [100, S] },
    b: { c: [80, 146], t: 150, mano: [120, 120], pie: [100, S] },
    codo: 1, rodilla: -1, objeto: { tipo: 'mancuerna' }, ritmo: 3,
  }),
  'sentadilla:maquina': lado({
    a: { c: [62, 146], t: 232, mano: [70, 152], pie: [134, 98] },
    b: { c: [62, 146], t: 232, mano: [70, 152], pie: [104, 116] },
    rodilla: -1, codo: 1, aparato: [linea([66, 152], [30, 116], 8), rect(48, 150, 36, 7), linea([66, 157], [66, SUELO], 4)],
    objeto: { tipo: 'plataforma', en: 'pies' }, ritmo: 3,
  }),
  'unilateral-pierna': lado({
    a: { c: [94, 113], t: 180, mano: [98, 160], pie: [124, S], pieL: [60, S], paL: 150 },
    b: { c: [92, 140], t: 180, mano: [96, 186], pie: [124, S], pieL: [60, S], paL: 150 },
    rodilla: -1, codo: 1, objeto: { tipo: 'mancuerna' }, ritmo: 3,
  }),
  'extension-rodilla': lado({
    a: { c: [80, 145], t: 186, mano: [90, 152], pie: [118, 180] },
    b: { c: [80, 145], t: 186, mano: [90, 152], pie: [150, 140] },
    rodilla: -1, codo: 1, aparato: asiento(70, 149, 40, 62), objeto: { tipo: 'almohadilla', en: 'pies' },
  }),
  'bisagra': lado({
    a: { c: [92, 113], t: 180, mano: [100, 126], pie: [96, S] },
    b: { c: [78, 110], t: 102, mano: [124, 160], pie: [96, S] },
    rodilla: -1, codo: 1, objeto: { tipo: 'disco', r: 12 }, ritmo: 3,
  }),
  'bisagra:mancuerna': lado({
    a: { c: [92, 113], t: 180, mano: [100, 126], pie: [96, S] },
    b: { c: [78, 110], t: 102, mano: [122, 160], pie: [96, S] },
    rodilla: -1, codo: 1, objeto: { tipo: 'mancuerna' }, ritmo: 3,
  }),
  'bisagra:corporal': lado({
    a: { c: [100, 118], t: 30, mano: [118, 92], pie: [50, 168] },
    b: { c: [100, 118], t: 135, mano: [128, 96], pie: [50, 168] },
    rodilla: 1, codo: -1, aparato: [linea([94, 126], [112, 112], 10), linea([100, 126], [100, SUELO], 4), linea([46, 176], [60, 170], 6)],
  }),
  'flexion-rodilla': lado({
    a: { c: [104, 132], t: 92, mano: [166, 146], pie: [36, 134], pa: 180 },
    b: { c: [104, 132], t: 92, mano: [166, 146], pie: [86, 98], pa: 180 },
    rodilla: -1, codo: 1, aparato: [rect(48, 138, 124, 7), linea([60, 145], [60, SUELO], 4), linea([160, 145], [160, SUELO], 4)],
    objeto: { tipo: 'almohadilla', en: 'pies' },
  }),
  'empuje-cadera': lado({
    a: { c: [98, 166], t: 247, mano: [100, 160], pie: [138, S] },
    b: { c: [100, 140], t: 278, mano: [102, 134], pie: [138, S] },
    rodilla: -1, codo: 1, aparato: banco(22, 62, 152), objeto: { tipo: 'disco', en: 'cadera' },
  }),
  'empuje-cadera:maquina': lado({
    a: { c: [98, 166], t: 247, mano: [100, 158], pie: [138, S] },
    b: { c: [100, 140], t: 278, mano: [102, 132], pie: [138, S] },
    rodilla: -1, codo: 1, aparato: banco(22, 62, 152), objeto: { tipo: 'almohadilla', en: 'cadera' },
  }),
  'empuje-cadera:corporal': lado({
    a: { c: [96, 176], t: 270, mano: [108, S - 3], pie: [132, S] },
    b: { c: [100, 150], t: 304, h: -34, mano: [108, S - 3], pie: [132, S] },
    rodilla: -1, codo: -1,
  }),
  'abduccion': frente({
    a: { c: [100, 140], mano: [112, 150], pie: [108, S], fm: 0.35 },
    b: { c: [100, 140], mano: [112, 150], pie: [134, S], fm: 0.35 },
    codo: -1, aparato: asientoFrente(144),
  }),
  'abduccion:polea': frente({
    a: { c: [100, 113], mano: [126, 118], pie: [110, S], pieI: [90, S] },
    b: { c: [100, 113], mano: [126, 118], pie: [152, 172], pieI: [90, S] },
    codo: -1, cable: [8, SUELO - 6], cableA: 'pies',
  }),
  'aduccion': frente({
    a: { c: [100, 140], mano: [112, 150], pie: [136, S], fm: 0.35 },
    b: { c: [100, 140], mano: [112, 150], pie: [108, S], fm: 0.35 },
    codo: -1, aparato: asientoFrente(144),
  }),
  'aduccion:polea': frente({
    a: { c: [100, 113], mano: [126, 118], pie: [148, 174], pieI: [88, S] },
    b: { c: [100, 113], mano: [126, 118], pie: [104, S], pieI: [88, S] },
    codo: -1, cable: [192, SUELO - 6], cableA: 'pies',
  }),
  'gemelo': lado({
    a: { c: [96, 113], t: 180, mano: [100, 160], pie: [98, S], pa: 90 },
    b: { c: [96, 98], t: 180, mano: [100, 145], pie: [96, 166], pa: 24 },
    codo: 1, rodilla: -1, ritmo: 2,
  }),
  'gemelo:maquina': lado({
    a: { c: [96, 113], t: 180, mano: [94, 66], pie: [98, S], pa: 90 },
    b: { c: [96, 98], t: 180, mano: [94, 51], pie: [96, 166], pa: 24 },
    codo: 1, rodilla: -1, ritmo: 2, objeto: { tipo: 'almohadilla', en: 'hombro', d: [-4, -4] },
  }),

  // ---------------- Core
  'core-estabilidad': lado({
    a: { c: [96, 164], t: 100, mano: [166, S + 1], pie: [38, S - 6], pa: 10 },
    b: { c: [96, 161], t: 100, mano: [166, S + 1], pie: [38, S - 6], pa: 10 },
    codo: -1, ritmo: 3,
  }),
  'core-flexion': lado({
    a: { ...sentado, t: 184, mano: [94, 92] }, b: { ...sentado, t: 146, mano: [118, 108] },
    rodilla: -1, codo: 1, aparato: asiento(76, 149), objeto: { tipo: 'agarre' },
  }),
};

/** Ejercicios con un movimiento propio (no el genérico de su patrón). */
const POR_EJERCICIO: Record<string, Variante> = {
  'face-pull': V['face-pull'],
  'sentadilla-hack': lado({
    a: { c: [96, 113], t: 172, mano: [92, 70], pie: [106, S] },
    b: { c: [80, 146], t: 150, mano: [100, 108], pie: [106, S] },
    codo: 1, rodilla: -1, objeto: { tipo: 'almohadilla', en: 'hombro', d: [-4, -4] }, ritmo: 3,
  }),
  'sentadilla-bulgara': lado({
    a: { c: [96, 113], t: 180, mano: [100, 160], pie: [124, S], pieL: [56, 146], paL: 160 },
    b: { c: [92, 142], t: 172, mano: [98, 188], pie: [124, S], pieL: [56, 146], paL: 160 },
    rodilla: -1, codo: 1, objeto: { tipo: 'mancuerna' }, ritmo: 3, aparato: banco(30, 62, 146),
  }),
  'subida-cajon': lado({
    a: { c: [100, 118], t: 178, mano: [102, 166], pie: [128, 146], pieL: [92, S] },
    b: { c: [124, 80], t: 180, mano: [126, 128], pie: [128, 146], pieL: [118, 140] },
    rodilla: -1, codo: 1, objeto: { tipo: 'mancuerna' }, ritmo: 3, aparato: [rect(108, 150, 50, 36, 4)],
  }),
  'zancadas': lado({
    a: { c: [80, 113], t: 180, mano: [82, 160], pie: [82, S], pieL: [80, S] },
    b: { c: [92, 142], t: 180, mano: [94, 188], pie: [126, S], pieL: [58, S], paL: 150 },
    rodilla: -1, codo: 1, objeto: { tipo: 'mancuerna' }, ritmo: 3,
  }),
  'curl-femoral-sentado': lado({
    a: { c: [80, 145], t: 186, mano: [90, 152], pie: [150, 140] },
    b: { c: [80, 145], t: 186, mano: [90, 152], pie: [110, 182] },
    rodilla: -1, codo: 1, aparato: asiento(70, 149, 40, 62), objeto: { tipo: 'almohadilla', en: 'pies' },
  }),
  'patada-gluteo-polea': lado({
    a: { c: [96, 113], t: 170, mano: [126, 84], pie: [100, 178], pieL: [94, S] },
    b: { c: [96, 113], t: 166, mano: [126, 84], pie: [40, 150], pieL: [94, S] },
    rodilla: -1, codo: 1, cable: [150, SUELO - 4], cableA: 'pies', aparato: [linea([128, 30], [128, SUELO], 4)],
  }),
  'sentadilla-sumo': frente({
    a: { c: [100, 113], mano: [106, 150], pie: [140, S] },
    b: { c: [100, 140], mano: [106, 178], pie: [140, S] },
    rodilla: -1, codo: 1, objeto: { tipo: 'mancuerna', en: 'manos' }, ritmo: 3,
  }),
  'gemelos-sentado': lado({
    a: { c: [80, 145], t: 186, mano: [116, 140], pie: [120, S], pa: 90 },
    b: { c: [80, 145], t: 186, mano: [116, 130], pie: [120, 172], pa: 34 },
    rodilla: -1, codo: 1, ritmo: 2, aparato: [rect(60, 149, 40, 7), linea([80, 156], [80, SUELO], 4)],
    objeto: { tipo: 'almohadilla', en: 'manos' },
  }),
  'gemelos-prensa': lado({
    a: { c: [62, 146], t: 232, mano: [70, 152], pie: [136, 100], pa: 160 },
    b: { c: [62, 146], t: 232, mano: [70, 152], pie: [140, 98], pa: 120 },
    rodilla: -1, codo: 1, ritmo: 2, aparato: [linea([66, 152], [30, 116], 8), rect(48, 150, 36, 7), linea([66, 157], [66, SUELO], 4)],
    objeto: { tipo: 'plataforma', en: 'pies' },
  }),
  'plancha-lateral': lado({
    a: { c: [96, 164], t: 108, mano: [158, S + 1], manoL: [144, 92], pie: [40, S - 2], pa: 60 },
    b: { c: [96, 154], t: 112, mano: [158, S + 1], manoL: [144, 92], pie: [40, S - 2], pa: 60 },
    codo: -1, ritmo: 3,
  }),
  'bicho-muerto': lado({
    a: { c: [112, 176], t: 270, mano: [66, 124], pie: [147, 140], pa: 90 },
    b: { c: [112, 176], t: 270, mano: [16, 172], manoL: [66, 124], pie: [147, 140], pieL: [182, 174], pa: 90, paL: 180 },
    codo: 1, rodilla: -1, ritmo: 3,
  }),
  'press-pallof': lado({
    a: { ...dePie(90), mano: [112, 84] }, b: { ...dePie(90), mano: [144, 84] },
    codo: 1, cable: [20, 84], aparato: [linea([20, 30], [20, SUELO], 4)], objeto: { tipo: 'agarre' },
  }),
  'rueda': lado({
    a: { c: [90, 140], t: 140, mano: [118, S], pie: [44, S], pa: 180 },
    b: { c: [104, 156], t: 104, mano: [174, S], pie: [44, S], pa: 180 },
    rodilla: 1, codo: 1, objeto: { tipo: 'rueda' }, ritmo: 3,
  }),
  'elevacion-piernas': lado({
    a: { c: [100, 108], t: 180, mano: [100, 14], pie: [100, 178] },
    b: { c: [102, 108], t: 182, mano: [100, 14], pie: [168, 104] },
    rodilla: 1, codo: 1, sinSuelo: true, aparato: [linea([60, 14], [140, 14], 6)], ritmo: 3,
  }),
  'crunch-polea': lado({
    a: { c: [92, 138], t: 172, mano: [108, 70], pie: [56, S], pa: 180 },
    b: { c: [86, 136], t: 112, mano: [124, 112], pie: [56, S], pa: 180 },
    rodilla: 1, codo: 1, cable: [100, 6], aparato: [linea([60, 2], [140, 2], 4)], objeto: { tipo: 'agarre' },
  }),
  'curl-predicador': V['curl-biceps:maquina'],
  'patada-triceps': lado({
    a: { c: [86, 112], t: 106, mano: [118, 120], pie: [88, S] },
    b: { c: [86, 112], t: 106, mano: [80, 108], pie: [88, S] },
    codo: -1, rodilla: -1, objeto: { tipo: 'mancuerna' }, aparato: banco(130, 186, 132),
  }),
  'curl-martillo': V['curl-biceps:mancuerna'],
  'dominadas-asistidas': V['tiron-vertical:corporal'],
};

/** Animación de un ejercicio (siempre hay alguna: si no, la de su patrón). */
export function varianteDe(id: string): Variante | null {
  if (POR_EJERCICIO[id]) return POR_EJERCICIO[id];
  const mov = MOVIMIENTOS[id];
  if (!mov) return null;
  return V[`${mov.patron}:${mov.equipo}`] ?? V[mov.patron] ?? null;
}

/** Para las pruebas: todas las animaciones con nombre. */
export const TODAS: Record<string, Variante> = { ...V, ...POR_EJERCICIO };

/** Estiramientos dinámicos del calentamiento (src/data/calentamiento.ts). */
export const ESTIRAMIENTOS: Record<string, Variante> = {
  'brazos-cruzados': frente({
    a: { c: [100, 113], mano: [80, 98], pie: [110, S] },
    b: { c: [100, 113], mano: [160, 92], pie: [110, S] },
    codo: -1, ritmo: 1.6,
  }),
  'pasar-palo': frente({
    a: { c: [100, 113], mano: [146, 150], pie: [110, S] },
    b: { c: [100, 113], mano: [144, 38], pie: [110, S] },
    codo: -1, ritmo: 2.6, objeto: { tipo: 'barra', r: 0 },
  }),
  'gato-camello': lado({
    a: { c: [72, 140], t: 82, h: 34, mano: [118, S + 1], pie: [36, S - 2], pa: 180 },
    b: { c: [72, 138], t: 98, h: -28, mano: [118, S + 1], pie: [36, S - 2], pa: 180 },
    codo: 1, rodilla: 1, ritmo: 3.4,
  }),
  'balanceo-pierna': lado({
    a: { ...dePie(), mano: [104, 158], pie: [148, 146], pieL: [98, S], pa: 60 },
    b: { ...dePie(), mano: [104, 158], pie: [54, 166], pieL: [98, S], pa: 120 },
    codo: 1, rodilla: 1, ritmo: 1.6, aparato: [linea([150, 40], [150, SUELO], 5)],
  }),
  'balanceo-lateral': frente({
    a: { c: [100, 113], mano: [118, 118], pie: [150, 168], pieI: [90, S] },
    b: { c: [100, 113], mano: [118, 118], pie: [88, 176], pieI: [90, S] },
    codo: 1, ritmo: 1.6,
  }),
  'sentadilla-sin-peso': lado({
    a: { c: [96, 113], t: 180, mano: [138, 98], pie: [100, S] },
    b: { c: [80, 146], t: 150, mano: [138, 108], pie: [100, S] },
    codo: 1, rodilla: -1, ritmo: 2.6,
  }),
  'bisagra-sin-peso': lado({
    a: { c: [92, 113], t: 180, mano: [104, 80], pie: [96, S] },
    b: { c: [78, 110], t: 102, mano: [122, 112], pie: [96, S] },
    rodilla: -1, codo: 1, ritmo: 2.6,
  }),
  'rodilla-pared': lado({
    a: { c: [100, 122], t: 172, mano: [156, 88], pie: [126, S], pieL: [62, S - 2], paL: 60 },
    b: { c: [112, 130], t: 168, mano: [156, 88], pie: [126, S], pieL: [62, S - 2], paL: 60 },
    rodilla: -1, codo: 1, ritmo: 2, aparato: [linea([164, 30], [164, SUELO], 6)],
  }),
  'puente-sin-peso': V['empuje-cadera:corporal'],
  'bicho-muerto': POR_EJERCICIO['bicho-muerto'],
};
