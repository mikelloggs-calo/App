// Animación de cada ejercicio: por id, si tiene una propia; si no, por patrón y material
// (`patron:equipo`), y si no, por patrón (src/data/movimientos.ts).
import { MOVIMIENTOS } from '../../../data/movimientos.ts';
import { MOVIMIENTOS_3D } from './calentamiento3d.ts';
import { SUELO, type Forma, type P, type Variante } from './figura.ts';

const S = SUELO - 4; // altura del tobillo con el pie en el suelo

// ---- Aparatos ----
const rect = (x: number, y: number, w: number, h: number, r = 3): Forma => ({ t: 'rect', x, y, w, h, r, c: 'aparato' });
const linea = (a: P, b: P, w = 6): Forma => ({ t: 'linea', a, b, w, c: 'aparato' });
/** En 3D, la misma barra a los dos costados (paralelas de fondos). */
const paralela = (a: P, b: P, w = 5): Forma => ({ t: 'linea', a, b, w, c: 'aparato', z: 0.25, doble: true });
/** Banco plano a la altura `y` entre x1 y x2. */
const banco = (x1: number, x2: number, y: number): Forma[] =>
  [rect(x1, y, x2 - x1, 7), linea([x1 + 8, y + 7], [x1 + 8, SUELO], 4), linea([x2 - 8, y + 7], [x2 - 8, SUELO], 4)];
/** Asiento con respaldo recto (de lado). */
const asiento = (x: number, y: number, ancho = 34, respaldo = 58): Forma[] =>
  [rect(x, y, ancho, 7), rect(x - 8, y - respaldo + 7, 8, respaldo), linea([x + ancho / 2, y + 7], [x + ancho / 2, SUELO], 4)];
/** Asiento visto de frente. */
const asientoFrente = (y: number): Forma[] => [rect(82, y, 36, 7), linea([100, y + 7], [100, SUELO], 4)];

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
    a: { ...tumbadoBanco, mano: [80, 82], ancho: 0.34 }, b: { ...tumbadoBanco, mano: [90, 114], ancho: 0.34 },
    rodilla: -1, abre: 0.42, aparato: banco(40, 126, 141.8), objeto: { tipo: 'disco', r: 11 },
  }),
  'empuje-horizontal:maquina': lado({
    a: { ...sentado, mano: [104, 100] }, b: { ...sentado, mano: [134, 100] },
    rodilla: -1, codo: 1, abre: 0.34, aparato: asiento(76, 150), objeto: { tipo: 'agarre' },
  }),
  'empuje-horizontal:corporal': lado({
    a: { c: [109, 154], t: 111, mano: [153, 184], pie: [44, 179], pa: 15 },
    b: { c: [115, 174], t: 94, mano: [153, 184], pie: [44, 179], pa: 15 },
    abre: 0.4, ritmo: 2.6,
  }),
  'empuje-inclinado': lado({
    a: { c: [100, 146], t: 215, mano: [100, 62], pie: [140, S] },
    b: { c: [100, 146], t: 215, mano: [88, 98], pie: [140, S] },
    rodilla: -1, abre: 0.45, aparato: [linea([90, 152], [50, 95], 8), rect(94, 150.6, 30, 7), linea([110, 157], [110, SUELO], 4)],
    objeto: { tipo: 'mancuerna' },
    mango: 'prono',
  }),
  'empuje-inclinado:maquina': lado({
    a: { ...sentado, mano: [102, 98] }, b: { ...sentado, mano: [128, 76] },
    rodilla: -1, codo: 1, aparato: asiento(76, 150), objeto: { tipo: 'agarre' },
  }),
  'aperturas': lado({
    a: { ...tumbadoBanco, mano: [78, 128], ancho: 0.7 }, b: { ...tumbadoBanco, mano: [76, 86], ancho: 0.1 },
    rodilla: -1, abre: 0.75, aparato: banco(40, 126, 141.8), objeto: { tipo: 'mancuerna' },
    mango: 'apertura',
  }),
  'aperturas:maquina': frente({
    a: { c: [100, 143], mano: [162, 99], pie: [116, S], fm: 0.4, fondo: 0.04 },
    b: { c: [100, 143], mano: [106, 101], pie: [116, S], fm: 0.4, fondo: 0.42 },
    codo: -1, codosFuera: true, aparato: asientoFrente(148.8), objeto: { tipo: 'agarre' },
    mango: 'vertical',
  }),
  'aperturas:polea': frente({
    a: { c: [100, 113], mano: [160, 64], pie: [114, S], fondo: 0.08 },
    b: { c: [100, 113], mano: [104, 98], pie: [114, S], fondo: 0.36 },
    codo: -1, codosFuera: true, cable: [192, 24], aparato: [linea([192, 14], [192, SUELO], 4), linea([8, 14], [8, SUELO], 4)],
    objeto: { tipo: 'agarre' },
    mango: 'cruce', cableDoble: true,
  }),

  // ---------------- Hombro
  'empuje-vertical': frente({
    a: { c: [100, 143], mano: [132, 87], pie: [116, S], fm: 0.4, fondo: 0.14 },
    b: { c: [100, 143], mano: [120, 45], pie: [116, S], fm: 0.4, fondo: 0.02 },
    codo: 1, aparato: asientoFrente(148.8), objeto: { tipo: 'barra' },
  }),
  'empuje-vertical:mancuerna': frente({
    a: { c: [100, 143], mano: [134, 87], pie: [116, S], fm: 0.4 },
    b: { c: [100, 143], mano: [120, 45], pie: [116, S], fm: 0.4 },
    codo: 1, aparato: asientoFrente(148.8), objeto: { tipo: 'mancuerna' },
    mango: 'prono',
  }),
  'empuje-vertical:maquina': frente({
    a: { c: [100, 143], mano: [134, 87], pie: [116, S], fm: 0.4 },
    b: { c: [100, 143], mano: [122, 47], pie: [116, S], fm: 0.4 },
    codo: 1, aparato: asientoFrente(148.8), objeto: { tipo: 'agarre' },
    mango: 'prono',
  }),
  'elevacion-lateral': frente({
    a: { c: [100, 113], mano: [122, 118], pie: [110, S] },
    b: { c: [100, 113], mano: [164, 70], pie: [110, S] },
    codo: -1, objeto: { tipo: 'mancuerna' },
    mango: 'lateral',
  }),
  'elevacion-lateral:maquina': frente({
    a: { c: [100, 143], mano: [124, 143], pie: [116, S], fm: 0.4 },
    b: { c: [100, 143], mano: [164, 99], pie: [116, S], fm: 0.4 },
    codo: -1, aparato: asientoFrente(148.8), objeto: { tipo: 'almohadilla' },
  }),
  'elevacion-lateral:polea': frente({
    a: { c: [100, 113], mano: [122, 118], manoI: [76, 118], pie: [110, S] },
    b: { c: [100, 113], mano: [164, 70], manoI: [76, 118], pie: [110, S] },
    codo: -1, cable: [40, SUELO - 4], aparato: [linea([40, 40], [40, SUELO], 4)], objeto: { tipo: 'agarre' },
    mango: 'lateral', agarra: [1, 0.3],
  }),
  'deltoide-posterior': lado({
    a: { c: [86, 116], t: 105, mano: [131, 152], pie: [100, S], ancho: 0.14 },
    b: { c: [86, 116], t: 105, mano: [132, 108], pie: [100, S], ancho: 0.68 },
    rodilla: -1, abre: 0.75, objeto: { tipo: 'mancuerna' },
    mango: 'lateral',
  }),
  'deltoide-posterior:maquina': frente({
    a: { c: [100, 143], mano: [106, 99], pie: [116, S], fm: 0.4, fondo: 0.42 },
    b: { c: [100, 143], mano: [162, 99], pie: [116, S], fm: 0.4, fondo: 0.04 },
    codo: -1, codosFuera: true, aparato: asientoFrente(148.8), objeto: { tipo: 'agarre' },
    mango: 'vertical',
  }),
  'deltoide-posterior:polea': frente({
    a: { c: [100, 113], mano: [96, 70], pie: [110, S], fondo: 0.4 },
    b: { c: [100, 113], mano: [164, 68], pie: [110, S], fondo: 0.04 },
    codo: -1, codosFuera: true, cable: [8, 66], aparato: [linea([8, 14], [8, SUELO], 4)], objeto: { tipo: 'agarre' },
    mango: 'vertical', cableDoble: true,
  }),
  'face-pull': lado({
    a: { ...dePie(80), mano: [146, 62], ancho: 0.08 }, b: { ...dePie(80), mano: [88, 54], ancho: 0.3 },
    codo: 1, abre: 0.7, cable: [192, 60], aparato: [linea([192, 14], [192, SUELO], 4)], objeto: { tipo: 'agarre' },
  }),

  // ---------------- Espalda
  'tiron-vertical': frente({
    a: { c: [100, 143], mano: [142, 25], pie: [116, S], fm: 0.4, fondo: 0.05 },
    b: { c: [100, 143], mano: [134, 91], pie: [116, S], fm: 0.4, fondo: 0.14 },
    codo: 1, cable: [100, 4], aparato: asientoFrente(148.8), objeto: { tipo: 'barra' },
  }),
  'tiron-vertical:maquina': frente({
    a: { c: [100, 143], mano: [140, 27], pie: [116, S], fm: 0.4, fondo: 0.05 },
    b: { c: [100, 143], mano: [132, 91], pie: [116, S], fm: 0.4, fondo: 0.1 },
    codo: 1, aparato: asientoFrente(148.8), objeto: { tipo: 'agarre' },
    mango: 'prono',
  }),
  'tiron-vertical:corporal': frente({
    a: { c: [100, 109], mano: [130, 22], pie: [106, 179], fondo: 0.15 },
    b: { c: [100, 74], mano: [130, 22], pie: [106, 144], fondo: 0.15 },
    codo: 1, sinSuelo: true, aparato: [{ ...linea([40, 22], [160, 22], 3), z: 0.15 } as Forma], ritmo: 3,
    mango: 'prono',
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
    codo: 1, rodilla: -1, cable: [192, 112], aparato: [
      rect(56, 150.6, 40, 7), linea([76, 157], [76, SUELO], 4), linea([192, 20], [192, SUELO], 4),
      rect(116, 174.6, 36, 4), linea([134, 178], [134, SUELO], 4),
    ],
    objeto: { tipo: 'agarre' },
    abre: 0.22,
  }),
  'tiron-horizontal:maquina': lado({
    a: { c: [76, 146], t: 180, mano: [130, 104], pie: [118, S] },
    b: { c: [76, 146], t: 180, mano: [94, 112], pie: [118, S] },
    rodilla: -1, codo: 1, aparato: [
      rect(56, 151, 40, 7), linea([76, 157], [76, SUELO], 4),
      { ...rect(87, 106, 7, 26), fondo: 0.1 } as Forma, linea([94, 118], [128, 118], 4), linea([128, 118], [128, SUELO], 4),
    ],
    objeto: { tipo: 'agarre' },
  }),
  'pullover': lado({
    a: { ...dePie(84), t: 168, mano: [140, 40], ancho: 0.18 }, b: { ...dePie(84), t: 168, mano: [112, 124], ancho: 0.18 },
    codo: 1, cable: [192, 18], aparato: [linea([192, 10], [192, SUELO], 4)], objeto: { tipo: 'agarre' },
    mango: 'prono',
  }),

  // ---------------- Brazos
  'curl-biceps': lado({
    a: { ...dePie(), mano: [106, 118] }, b: { ...dePie(), mano: [116, 74] },
    objeto: { tipo: 'disco', r: 10 },
    mango: 'supino',
  }),
  'curl-biceps:mancuerna': lado({
    a: { ...dePie(), mano: [102, 118] }, b: { ...dePie(), mano: [114, 72] },
    objeto: { tipo: 'mancuerna' },
    mango: 'supino',
  }),
  'curl-biceps:polea': lado({
    a: { ...dePie(), mano: [106, 118], ancho: 0.17 }, b: { ...dePie(), mano: [116, 72], ancho: 0.17 },
    cable: [150, SUELO - 2], objeto: { tipo: 'agarre' },
    mango: 'supino',
  }),
  'curl-biceps:maquina': lado({
    a: { ...sentado, mano: [131, 134], ancho: 0.2 }, b: { ...sentado, mano: [104, 90], ancho: 0.2 },
    rodilla: -1, codo: 1, aparato: [rect(64, 150, 40, 7), linea([84, 157], [84, SUELO], 4), { ...linea([99.7, 125.7], [112.7, 133.9], 8), fondo: 0.29 } as Forma, linea([109, 134], [109, SUELO], 4)],
    objeto: { tipo: 'agarre' },
    mango: 'supino',
  }),
  'extension-triceps': lado({
    a: { ...dePie(90), mano: [116, 90], ancho: 0.15 }, b: { ...dePie(90), mano: [104, 120], ancho: 0.15 },
    cable: [124, 6], aparato: [linea([124, 2], [190, 2], 4), linea([190, 2], [190, SUELO], 4)], objeto: { tipo: 'agarre' },
    mango: 'prono',
  }),
  'extension-triceps:barra': lado({
    a: { ...tumbadoBanco, mano: [62, 104] }, b: { ...tumbadoBanco, mano: [72, 82] },
    rodilla: -1, codo: 1, aparato: banco(40, 126, 141.8), objeto: { tipo: 'disco', r: 10 },
  }),
  'extension-triceps:mancuerna': lado({
    a: { ...dePie(), mano: [82, 48], ancho: 0.2 }, b: { ...dePie(), mano: [100, 16], ancho: 0.2 },
    codo: 1, objeto: { tipo: 'mancuerna' },
  }),
  'extension-triceps:corporal': lado({
    a: { c: [97, 84], t: 176, mano: [100, 96], pie: [70, 140], pa: 20, ancho: 0.25 },
    b: { c: [101, 117], t: 160, mano: [100, 96], pie: [74, 173], pa: 20, ancho: 0.25 },
    codo: 1, ritmo: 2.6, aparato: [paralela([70, 96], [132, 96], 3.4), paralela([76, 96], [76, SUELO], 4), paralela([126, 96], [126, SUELO], 4)],
    mango: 'lateral',
  }),
  'extension-triceps:maquina': lado({
    a: { ...sentado, mano: [104, 106] }, b: { ...sentado, mano: [100, 140] },
    rodilla: -1, aparato: asiento(76, 150), objeto: { tipo: 'agarre' },
  }),

  // ---------------- Pierna
  'sentadilla': lado({
    a: { c: [96, 113], t: 180, mano: [92, 58], pie: [100, S], ancho: 0.42 },
    b: { c: [80, 146], t: 142, mano: [110, 101], pie: [100, S], ancho: 0.42 },
    codo: 1, rodilla: -1, objeto: { tipo: 'disco', en: 'hombro', r: 12, d: [-6, 0] }, ritmo: 3,
  }),
  'sentadilla:mancuerna': lado({
    a: { c: [96, 113], t: 180, mano: [98, 160], pie: [100, S] },
    b: { c: [80, 146], t: 150, mano: [106, 190], pie: [100, S] },
    codo: 1, rodilla: -1, objeto: { tipo: 'mancuerna' }, ritmo: 3,
  }),
  'sentadilla:maquina': lado({
    a: { c: [62, 146], t: 232, mano: [70, 152], pie: [134, 98], pa: 214 },
    b: { c: [62, 146], t: 232, mano: [70, 152], pie: [104, 116], pa: 214 },
    rodilla: -1, codo: 1, aparato: [linea([53.8, 153.5], [14, 126.5], 8), rect(54, 151.2, 26, 7), linea([68, 158], [68, SUELO], 4)],
    objeto: { tipo: 'plataforma', en: 'pies' }, esfuerzo: 'vuelta', ritmo: 3,
    asas: true,
  }),
  'unilateral-pierna': lado({
    a: { c: [94, 113], t: 180, mano: [98, 160], pie: [124, S], pieL: [60, 174.5], paL: 40 },
    b: { c: [92, 140], t: 180, mano: [96, 186], pie: [124, S], pieL: [60, 174.5], paL: 40 },
    rodilla: -1, codo: 1, objeto: { tipo: 'mancuerna' }, ritmo: 3,
  }),
  'extension-rodilla': lado({
    a: { c: [80, 145], t: 186, mano: [90, 152], pie: [118, 180] },
    b: { c: [80, 145], t: 186, mano: [90, 152], pie: [150, 140] },
    rodilla: -1, codo: 1, aparato: asiento(69, 150, 34, 62), objeto: { tipo: 'almohadilla', en: 'pies' },
    asas: true,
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
    a: { c: [100, 118], t: 30, mano: [112, 152], pie: [50, 168] },
    b: { c: [100, 118], t: 135, mano: [128, 96], pie: [50, 168] },
    rodilla: -1, codo: -1, aparato: [
      linea([84, 153], [93, 144], 8), linea([90, 150], [90, SUELO], 4),
      linea([51, 178], [67, 172.5], 6), linea([59, 178], [59, SUELO], 4),
    ],
  }),
  'flexion-rodilla': lado({
    a: { c: [104, 132], t: 92, mano: [166, 146], pie: [30, 135], pa: 330, ancho: 0.27 },
    b: { c: [104, 132], t: 92, mano: [166, 146], pie: [79.6, 98.3], pa: 220, ancho: 0.27 },
    rodilla: -1, codo: 1, aparato: [rect(70, 143, 102, 7), linea([80, 150], [80, SUELO], 4), linea([160, 150], [160, SUELO], 4)],
    objeto: { tipo: 'almohadilla', en: 'pies', detras: true },
    asas: true,
  }),
  'empuje-cadera': lado({
    a: { c: [99.5, 162], t: 247, h: -14, mano: [100, 160], pie: [138, S] },
    b: { c: [100, 140], t: 278, h: -22, mano: [102, 134], pie: [138, S] },
    rodilla: -1, codo: 1, aparato: banco(18, 58, 150.4), objeto: { tipo: 'disco', en: 'cadera' },
  }),
  'empuje-cadera:maquina': lado({
    a: { c: [99.5, 162], t: 247, h: -14, mano: [100, 158], pie: [138, S] },
    b: { c: [100, 140], t: 278, h: -22, mano: [102, 132], pie: [138, S] },
    rodilla: -1, codo: 1, aparato: banco(18, 58, 150.4), objeto: { tipo: 'almohadilla', en: 'cadera' },
  }),
  'empuje-cadera:corporal': lado({
    a: { c: [90, 179], t: 270, mano: [100, 183], pie: [132, S] },
    b: { c: [90, 163], t: 295, h: -25, mano: [100, 183], pie: [132, S] },
    rodilla: -1, codo: -1, ritmo: 2.6,
  }),
  'abduccion': frente({
    a: { c: [100, 143], mano: [127, 151], pie: [108, S], fm: 0.35 },
    b: { c: [100, 143], mano: [127, 151], pie: [134, S], fm: 0.35 },
    codo: -1, esfuerzo: 'ida', aparato: asientoFrente(149.6),
    asas: true, mango: 'lateral',
  }),
  'abduccion:polea': frente({
    a: { c: [100, 113], mano: [126, 118], pie: [110, S], pieI: [90, S] },
    b: { c: [100, 113], mano: [126, 118], pie: [152, 172], pieI: [90, S] },
    codo: -1, cable: [8, SUELO - 6], cableA: 'pies',
  }),
  'aduccion': frente({
    a: { c: [100, 143], mano: [127, 151], pie: [136, S], fm: 0.35 },
    b: { c: [100, 143], mano: [127, 151], pie: [108, S], fm: 0.35 },
    codo: -1, esfuerzo: 'ida', aparato: asientoFrente(149.6),
    asas: true, mango: 'lateral',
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
    a: { c: [96, 113], t: 180, mano: [116, 74], pie: [98, S], pa: 90, ancho: 0.17 },
    b: { c: [96, 98], t: 180, mano: [116, 59], pie: [96, 166], pa: 24, ancho: 0.17 },
    codo: 1, rodilla: -1, ritmo: 2, objeto: { tipo: 'almohadilla', en: 'hombro' }, agarra: [1, 1],
  }),

  // ---------------- Core
  'core-estabilidad': lado({
    a: { c: [93, 165], t: 101, mano: [155, 184], pie: [24, 179], pa: 15 },
    b: { c: [93, 163], t: 101, mano: [155, 184], pie: [24, 179], pa: 15 },
    abre: 0.22, esfuerzo: 'quieto', ritmo: 4,
  }),
  'core-flexion': lado({
    a: { ...sentado, mano: [94, 92] }, b: { ...sentado, t: 146, mano: [118, 108], curva: -0.05 },
    rodilla: -1, codo: 1, aparato: asiento(76, 150), objeto: { tipo: 'agarre' },
  }),
};

/** Ejercicios con un movimiento propio (no el genérico de su patrón). */
const POR_EJERCICIO: Record<string, Variante> = {
  'face-pull': V['face-pull'],
  'sentadilla-hack': lado({
    a: { c: [96, 113], t: 172, mano: [122, 74], pie: [106, S], ancho: 0.17 },
    b: { c: [80, 146], t: 150, mano: [124, 111], pie: [106, S], ancho: 0.17 },
    codo: 1, rodilla: -1, objeto: { tipo: 'almohadilla', en: 'hombro' }, agarra: [1, 1], ritmo: 3,
  }),
  'sentadilla-bulgara': lado({
    a: { c: [96, 113], t: 180, mano: [100, 160], pie: [124, S], pieL: [56, 146], paL: 285 },
    b: { c: [92, 142], t: 172, mano: [98, 188], pie: [124, S], pieL: [56, 146], paL: 285 },
    rodilla: -1, codo: 1, objeto: { tipo: 'mancuerna' }, ritmo: 3, aparato: banco(26, 58, 151),
  }),
  'subida-cajon': lado({
    a: { c: [100, 118], t: 178, mano: [102, 166], pie: [128, 146], pieL: [92, S] },
    b: { c: [124, 80], t: 180, mano: [126, 128], pie: [128, 146], pieL: [118, 140] },
    rodilla: -1, codo: 1, objeto: { tipo: 'mancuerna' }, ritmo: 3, aparato: [rect(117, 153, 44, 33, 4)],
  }),
  'zancadas': lado({
    a: { c: [80, 113], t: 180, mano: [82, 160], pie: [82, S], pieL: [80, S] },
    b: { c: [92, 142], t: 180, mano: [94, 188], pie: [126, S], pieL: [58, 174.5], paL: 40 },
    rodilla: -1, codo: 1, objeto: { tipo: 'mancuerna' }, ritmo: 3,
  }),
  'curl-femoral-sentado': lado({
    a: { c: [80, 145], t: 186, mano: [90, 152], pie: [150, 140] },
    b: { c: [80, 145], t: 186, mano: [90, 152], pie: [110, 182] },
    rodilla: -1, codo: 1, aparato: asiento(69, 150, 34, 62), objeto: { tipo: 'almohadilla', en: 'pies', detras: true },
    asas: true,
  }),
  'patada-gluteo-polea': lado({
    a: { c: [96, 113], t: 170, mano: [126, 84], pie: [100, 178], pieL: [94, S] },
    b: { c: [96, 113], t: 166, mano: [126, 84], pie: [40, 150], pieL: [94, S] },
    rodilla: -1, codo: 1, cable: [150, SUELO - 4], cableA: 'pies', aparato: [linea([128, 30], [128, SUELO], 4)],
    travesano: 0.32,
  }),
  'sentadilla-sumo': frente({
    a: { c: [100, 113], mano: [101.2, 115], pie: [140, S], fondo: 0.14 },
    b: { c: [100, 140], mano: [101.2, 142], pie: [140, S], fondo: 0.14 },
    rodilla: -1, codo: 1, objeto: { tipo: 'mancuerna', en: 'manos' }, ritmo: 3,
  }),
  'gemelos-sentado': lado({
    a: { c: [80, 145], t: 186, mano: [113, 128], pie: [120, S], pa: 90 },
    b: { c: [80, 145], t: 186, mano: [113, 118], pie: [120, 172], pa: 34 },
    rodilla: -1, codo: 1, ritmo: 2, aparato: [rect(60, 150, 40, 7), linea([80, 157], [80, SUELO], 4)],
    objeto: { tipo: 'almohadilla', en: 'manos' },
  }),
  'gemelos-prensa': lado({
    a: { c: [62, 146], t: 232, mano: [70, 152], pie: [136, 100], pa: 226 },
    b: { c: [62, 146], t: 232, mano: [70, 152], pie: [140, 98], pa: 180 },
    rodilla: -1, codo: 1, ritmo: 2, aparato: [linea([53.8, 153.5], [14, 126.5], 8), rect(54, 151.2, 26, 7), linea([68, 158], [68, SUELO], 4)],
    objeto: { tipo: 'plataforma', en: 'pies' },
    asas: true,
  }),
  'plancha-lateral': frente({
    a: { c: [104, 113], mano: [141, 84], manoI: [36, 58], pie: [103, S], fondo: 0.27 },
    b: { c: [100, 113], mano: [141, 84], manoI: [36, 58], pie: [103, S], fondo: 0.27 },
    deCostado: true, esfuerzo: 'quieto', ritmo: 4,
  }),
  'bicho-muerto': lado({
    a: { c: [112, 176], t: 270, mano: [66, 124], pie: [147, 140], pa: 90 },
    b: { c: [112, 176], t: 270, mano: [16, 172], manoL: [66, 124], pie: [147, 140], pieL: [182, 174], pa: 90, paL: 180 },
    codo: 1, rodilla: -1, esfuerzo: 'fluido', ritmo: MOVIMIENTOS_3D['bicho-muerto'].ritmo, en3D: MOVIMIENTOS_3D['bicho-muerto'],
  }),
  'press-pallof': frente({
    a: { c: [100, 113], mano: [102, 76], pie: [114, S], fondo: 0.2 },
    b: { c: [100, 113], mano: [102, 74], pie: [114, S], fondo: 0.5 },
    codo: 1, cable: [8, 78], aparato: [linea([8, 30], [8, SUELO], 4)], objeto: { tipo: 'agarre' },
  }),
  'rueda': lado({
    a: { c: [92, 147], t: 138, mano: [124, 179], pie: [57, S], pa: 285, curva: -0.035, ancho: 0.15 },
    b: { c: [119, 159], t: 103, mano: [190, 179], pie: [57, S], pa: 285, ancho: 0.15 },
    rodilla: -1, codo: 1, esfuerzo: 'vuelta', objeto: { tipo: 'rueda' }, ritmo: 3.4,
    abre: 0.22,
  }),
  'elevacion-piernas': lado({
    a: { c: [100, 108], t: 180, mano: [100, 14], pie: [100, 178] },
    b: { c: [102, 108], t: 182, mano: [100, 14], pie: [168, 104], curva: -0.03 },
    rodilla: -1, codo: 1, sinSuelo: true, travesano: 0.6, ritmo: 3,
  }),
  'crunch-polea': lado({
    a: { c: [92, 146], t: 172, mano: [114, 78], ancho: 0.13, pie: [56, S], pa: 285 },
    b: { c: [88, 145], t: 112, mano: [143, 115], ancho: 0.13, pie: [56, S], pa: 285, curva: -0.06 },
    rodilla: -1, codo: 1, cable: [100, 6], aparato: [linea([60, 2], [140, 2], 4)], objeto: { tipo: 'agarre' },
  }),
  'curl-predicador': V['curl-biceps:maquina'],
  'patada-triceps': lado({
    // Con una mano apoyada en el banco; la otra extiende el codo hacia atrás.
    a: { c: [86, 112], t: 106, mano: [118, 120], manoL: [142, 146], pie: [88, S], anchoL: 0.1 },
    b: { c: [86, 112], t: 106, mano: [80, 108], manoL: [142, 146], pie: [88, S], anchoL: 0.1 },
    rodilla: -1, objeto: { tipo: 'mancuerna' }, aparato: banco(126, 186, 148), agarra: [0, 1], apoyo: 148,
  }),
  'curl-martillo': { ...V['curl-biceps:mancuerna'], mango: 'neutro' },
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

/** Estiramientos dinámicos del calentamiento (src/data/calentamiento.ts): movilidad, ida y vuelta sin parar. */
export const ESTIRAMIENTOS: Record<string, Variante> = Object.fromEntries(Object.entries({
  'brazos-cruzados': frente({
    a: { c: [100, 113], mano: [80, 70], manoI: [118, 76], pie: [110, S], fondo: 0.38 },
    b: { c: [100, 113], mano: [162, 68], manoI: [38, 68], pie: [110, S], fondo: 0.06 },
    codo: -1, ritmo: 1.6,
  }),
  'pasar-palo': frente({
    a: { c: [100, 113], mano: [146, 112], pie: [110, S], fondo: 0.18 },
    b: { c: [100, 113], mano: [146, 22], pie: [110, S], fondo: -0.02 },
    codo: -1, ritmo: 2.6, objeto: { tipo: 'barra', r: 0 },
  }),
  'gato-camello': lado({
    a: { c: [70, 148], t: 112, h: 34, mano: [105, 183], pie: [35, 181], pa: 285, curva: 0.045 },
    b: { c: [70, 148], t: 112, h: -28, mano: [105, 183], pie: [35, 181], pa: 285, curva: -0.06 },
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
    a: { c: [100, 122], t: 172, mano: [154, 88], pie: [126, S], pieL: [62, S - 2], paL: 60 },
    b: { c: [112, 130], t: 168, mano: [154, 88], pie: [126, S], pieL: [62, S - 2], paL: 60 },
    rodilla: -1, codo: 1, ritmo: 2, agarra: [0, 0], aparato: [linea([164, 30], [164, SUELO], 6)],
  }),
  'puente-sin-peso': V['empuje-cadera:corporal'],
  'bicho-muerto': POR_EJERCICIO['bicho-muerto'],
}).map(([id, v]) => [id, { ...v, esfuerzo: 'fluido', en3D: MOVIMIENTOS_3D[id], ritmo: MOVIMIENTOS_3D[id].ritmo } as Variante]));
