// Figura animada de los ejercicios: un esqueleto sencillo (de lado o de frente) que va de una
// postura inicial a una final y vuelve. Cada postura dice dónde están la cadera, el tronco, las
// manos y los pies; codos y rodillas se calculan solos (cinemática inversa de dos segmentos), así
// las manos siguen en la barra y los pies en el suelo durante todo el movimiento.
//
// Todo es geometría pura: devuelve una lista de formas que pinta Demostracion.tsx (y las pruebas).

import type { Movimiento3D } from './mancu3d.ts';

export type P = [number, number];

/** Lienzo de 200 × 200; el suelo está en y = SUELO. */
export const SUELO = 186;
/** Longitudes de los segmentos. */
export const L = { tronco: 46, cuello: 4, cabeza: 10.5, brazo: 27, antebrazo: 25, muslo: 36, tibia: 35, pie: 11, hombros: 15, caderas: 8 };

/** Postura vista de lado (mira hacia la derecha). Ángulos en grados: 0 abajo, 90 adelante, 180 arriba. */
export interface PoseLado {
  /** Cadera. */
  c: P;
  /** Dirección del tronco (de la cadera a los hombros): 180 de pie, 90 tumbado boca abajo, 270 boca arriba. */
  t: number;
  /** Giro extra de la cabeza. */
  h?: number;
  mano: P;
  /** Mano del lado lejano (si no, la misma). */
  manoL?: P;
  pie: P;
  pieL?: P;
  /** Dirección del pie (90 = plano hacia delante). */
  pa?: number;
  paL?: number;
  /** Solo en 3D: distancia de cada mano al centro del cuerpo, en metros (si no, según lo que sujeta). */
  ancho?: number;
  /** Lo mismo para la mano lejana, si va por su cuenta (apoyada en un banco). */
  anchoL?: number;
  /** Solo en 3D: espalda redondeada (negativo, crunch) o arqueada (positivo), en metros en su punto medio. */
  curva?: number;
}

/** Postura vista de frente: el lado derecho de la imagen; el izquierdo es su espejo salvo que se indique. */
export interface PoseFrente {
  c: P;
  mano: P;
  manoI?: P;
  pie: P;
  pieI?: P;
  /** Escorzo del muslo (sentado de frente el muslo se ve corto). */
  fm?: number;
  /** Solo en 3D: cuánto adelantan las manos el pecho, en metros (si no, pegadas al cuerpo). */
  fondo?: number;  /** Solo en 3D: espalda redondeada (negativo) o arqueada (positivo), en metros en su punto medio. */
  curva?: number;
}

export type Objeto = 'disco' | 'mancuerna' | 'agarre' | 'barra' | 'rueda' | 'plataforma' | 'almohadilla';
type Anclaje = 'manos' | 'cadera' | 'hombro' | 'pies';

export type Forma =
  /** En 3D, `z` separa la línea del centro (de lado, hacia el costado; de frente, hacia delante) y `doble` la repite al otro costado. */
  | { t: 'linea'; a: P; b: P; w: number; c: Capa; z?: number; doble?: boolean; fondo?: number }
  | { t: 'circulo'; p: P; r: number; c: Capa }
  /** En 3D y de lado, `fondo` es la mitad del ancho de la pieza, en metros (0,17 si no se dice). */
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; c: Capa; fondo?: number }
  | { t: 'poli'; p: P[]; c: Capa };

/**
 * Capas de color: cuerpo (la silueta de Mancu), músculo (cada músculo encima, separado por la
 * silueta), activo (el músculo que trabaja el ejercicio), ojo (la mancuerna), miembros del lado
 * lejano, objeto (pesas), aparato fijo y cable.
 */
export type Capa = 'cuerpo' | 'musculo' | 'activo' | 'ojo' | 'lejos' | 'objeto' | 'aparato' | 'cable';

/** Músculos que se dibujan (y se pueden iluminar). */
export type MusculoFigura =
  | 'pecho' | 'espalda' | 'hombro' | 'biceps' | 'triceps' | 'antebrazo' | 'core'
  | 'gluteo' | 'cuadriceps' | 'femoral' | 'aductores' | 'gemelo' | 'tibial';

/**
 * Cómo coge la mano lo que sujeta (solo en 3D). «prono» y «supino»: barra de lado a lado, con la palma
 * hacia atrás o hacia delante si el brazo cuelga. «neutro»: las palmas se miran. «lateral»: mango hacia
 * delante y palma hacia el muslo, que acaba mirando abajo al abrir el brazo (elevaciones). «apertura»:
 * igual, pero la palma acaba arriba (aperturas tumbado). «vertical»: mango de pie (contractora). «cruce»:
 * inclinado (cruces en polea).
 */
export type Mango = 'prono' | 'supino' | 'neutro' | 'lateral' | 'apertura' | 'vertical' | 'cruce';

interface Comun {
  mango?: Mango;
  /** Solo en 3D: asas fijas en el asiento o el banco, donde se agarran las manos quietas. */
  asas?: boolean;
  /** Solo en 3D: barra fija de lado a lado por donde agarran las manos (la mitad de su largo, en metros). */
  travesano?: number;
  /** Solo en 3D: altura (del dibujo) de la superficie donde se apoya plana la mano libre; si no se dice, el suelo. */
  apoyo?: number;
  /** De frente: un cable a cada mano, en espejo (el otro lado de la polea). */
  cableDoble?: boolean;
  /** Signo de la flexión de codos y rodillas (cambia hacia dónde se doblan; rodillas: -1 por defecto, hacia delante). */
  codo?: 1 | -1;
  rodilla?: 1 | -1;
  /** Partes fijas: banco, asiento, barra de dominadas… */
  aparato?: Forma[];
  /** Qué se mueve con el cuerpo y dónde va. */
  objeto?: { tipo: Objeto; en?: Anclaje; r?: number; d?: P; /** Rodillo de los pies: por detrás del tobillo (curl femoral) en vez de por delante. */ detras?: boolean };
  /** Punto fijo del que sale un cable hasta las manos (o los pies). */
  cable?: P;
  cableA?: 'manos' | 'pies';
  /** Solo en 3D: hasta dónde se abren los codos hacia fuera, en metros desde el centro (presses, flexiones). */
  abre?: number;
  /** Solo en 3D y de frente: el cuerpo se tumba de lado sobre la mano derecha de la imagen (plancha lateral). */
  deCostado?: boolean;
  /** Manos en línea recta de una postura a otra (si no, giran por hombro y codo). */
  recto?: boolean;
  /**
   * Qué tramo es el esfuerzo (más rápido): «ida» (de a a b) o «vuelta»; «quieto» para aguantar
   * (planchas: solo respira) y «fluido» para la movilidad (ida y vuelta iguales, sin parar). Si no
   * se indica, se deduce: el tramo que sube el peso, aleja el cable o levanta el cuerpo.
   */
  esfuerzo?: 'ida' | 'vuelta' | 'quieto' | 'fluido';
  /** Segundos de una repetición completa (ida y vuelta). */
  ritmo?: number;
  /** Sin suelo (colgado). */
  sinSuelo?: boolean;
  /** Solo en 3D: cuánto cierra cada mano [derecha, izquierda] (0 abierta, 1 agarra). Si no, se deduce. */
  agarra?: [number, number];
  /** Solo en 3D: el ciclo entero hecho a mano, por articulaciones (calentamiento3d.ts). El dibujo 2D queda de respaldo. */
  en3D?: Movimiento3D;
  /** De frente: las manos se juntan por delante y los codos quedan siempre hacia fuera (aperturas, pájaros). */
  codosFuera?: boolean;
}
export type Variante =
  | (Comun & { vista: 'lado'; a: PoseLado; b: PoseLado })
  | (Comun & { vista: 'frente'; a: PoseFrente; b: PoseFrente });

const R = Math.PI / 180;
export const dir = (a: number): P => [Math.sin(a * R), Math.cos(a * R)];
export const mas = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k];
const mezcla = (a: number, b: number, s: number) => a + (b - a) * s;
const mezclaP = (a: P, b: P, s: number): P => [mezcla(a[0], b[0], s), mezcla(a[1], b[1], s)];

/**
 * Dos segmentos (l1, l2) desde `base` hacia `objetivo`: devuelve la articulación del medio y el
 * extremo. Si no llega, se estira hacia el objetivo. `signo` elige hacia qué lado se dobla.
 */
export function ik(base: P, objetivo: P, l1: number, l2: number, signo: 1 | -1): [P, P] {
  const dx = objetivo[0] - base[0];
  const dy = objetivo[1] - base[1];
  const d = Math.min(l1 + l2 - 0.001, Math.max(Math.abs(l1 - l2) + 0.001, Math.hypot(dx, dy) || 0.001));
  const ang = Math.atan2(dy, dx);
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const off = Math.acos(Math.max(-1, Math.min(1, cos))) * signo;
  const medio: P = [base[0] + l1 * Math.cos(ang + off), base[1] + l1 * Math.sin(ang + off)];
  const mx = objetivo[0] - medio[0];
  const my = objetivo[1] - medio[1];
  const n = Math.hypot(mx, my) || 1;
  return [medio, [medio[0] + (mx / n) * l2, medio[1] + (my / n) * l2]];
}

/**
 * Fase de la animación (0 postura a, 1 postura b) en el instante `u` de la repetición, en [0, 1).
 * Con la variante, a ritmo de persona: el esfuerzo (subir el peso) va en algo menos de un tercio
 * de la repetición, la bajada controlada en casi la mitad, con una pausa corta arriba y otra abajo;
 * las planchas respiran y la movilidad va y vuelve sin parar. En u = 0,5 siempre está en b.
 */
export function fase(u: number, v?: Variante): number {
  const suave = (x: number) => { const y = Math.min(1, Math.max(0, x)); return Math.min(1, y * y * y * (y * (y * 6 - 15) + 10)); };
  const tramo = (x: number, desde: number, hasta: number) => suave((x - desde) / (hasta - desde));
  const e = v ? esfuerzoDe(v) : null;
  if (e === 'quieto' || e === 'fluido') return 0.5 - 0.5 * Math.cos(2 * Math.PI * u);
  if (e === 'ida') return u < 0.5 ? tramo(u, 0.08, 0.4) : 1 - tramo(u, 0.5, 0.94);
  if (e === 'vuelta') return u < 0.5 ? tramo(u, 0.06, 0.5) : 1 - tramo(u, 0.58, 0.9);
  const x = u < 0.5 ? u * 2 : 2 - u * 2;
  const y = Math.min(1, Math.max(0, (x - 0.08) / 0.84));
  return y * y * (3 - 2 * y);
}

/** Qué tramo de la variante es el esfuerzo (ver Comun.esfuerzo). */
export function esfuerzoDe(v: Variante): 'ida' | 'vuelta' | 'quieto' | 'fluido' {
  if (v.esfuerzo) return v.esfuerzo;
  const alto = (p: P) => -p[1];
  const d = (p: P, q: P) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const sube = (a: number, b: number): 'ida' | 'vuelta' | null => (Math.abs(b - a) < 1 ? null : b > a ? 'ida' : 'vuelta');
  const o = v.objeto;
  if (v.cable) {
    const fin = (q: PoseLado | PoseFrente) => (v.cableA === 'pies' ? q.pie : q.mano);
    return (d(fin(v.b), v.cable) > d(fin(v.a), v.cable) ? 'ida' : 'vuelta');
  }
  if (o && (o.en === 'pies' || o.tipo === 'agarre' || (o.tipo === 'almohadilla' && (o.en ?? 'manos') === 'manos'))) return 'ida';
  if (o && o.en === 'hombro') return sube(alto(v.a.c), alto(v.b.c)) ?? 'ida';
  if (o && (o.en ?? 'manos') === 'manos') return sube(alto(v.a.mano), alto(v.b.mano)) ?? 'ida';
  return sube(alto(v.a.c), alto(v.b.c)) ?? sube(alto(v.a.pie), alto(v.b.pie)) ?? sube(alto(v.a.mano), alto(v.b.mano)) ?? 'quieto';
}

/** Cómo se doblan codos y rodillas y si las manos van en línea recta (si no, giran por las articulaciones). */
export interface Doblez {
  codo?: 1 | -1;
  rodilla?: 1 | -1;
  recto?: boolean;
}

const angulo = (p: P) => Math.atan2(p[1], p[0]);
const mezclaAngulo = (a: number, b: number, s: number) => {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * s;
};

/**
 * Extremo de un miembro (mano o pie) entre dos posturas. Si no se mueve, se queda donde está
 * (agarrado o apoyado). Si se mueve, cada segmento gira de su ángulo inicial al final, como una
 * articulación: el curl describe un arco alrededor del codo y la pierna que se balancea, alrededor
 * de la cadera, en vez de cortar en línea recta.
 */
function mezclaMiembro(baseA: P, finA: P, baseB: P, finB: P, base: P, l1: number, l2: number, signo: 1 | -1, s: number): P {
  if (Math.hypot(finA[0] - finB[0], finA[1] - finB[1]) < 0.5) return finA;
  const [ca, ma] = ik(baseA, finA, l1, l2, signo);
  const [cb, mb] = ik(baseB, finB, l1, l2, signo);
  const t1 = mezclaAngulo(angulo(resta(ca, baseA)), angulo(resta(cb, baseB)), s);
  const t2 = mezclaAngulo(angulo(resta(ma, ca)), angulo(resta(mb, cb)), s);
  return [base[0] + l1 * Math.cos(t1) + l2 * Math.cos(t2), base[1] + l1 * Math.sin(t1) + l2 * Math.sin(t2)];
}

const fijo = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5;

/**
 * Raíz de una cadena (la cadera desde el pie apoyado, o el hombro desde la mano agarrada): en vez
 * de ir en línea recta, sale de girar tobillo y rodilla (o muñeca y codo) de su ángulo inicial al
 * final. Así la cadera de la sentadilla va atrás y abajo en curva, y el cuerpo de la flexión gira
 * sobre las puntas de los pies. Las dos posturas extremas quedan exactamente donde se dibujaron.
 */
function mezclaRaiz(raizA: P, raizB: P, fin: P, l1: number, l2: number, signo: 1 | -1, s: number, l1b = l1, l1s = l1): P {
  const segs = (raiz: P, largo1: number) => {
    const [m] = ik(raiz, fin, largo1, l2, signo);
    return [angulo(resta(m, fin)), angulo(resta(raiz, m))];
  };
  const [a1, a2] = segs(raizA, l1);
  const [b1, b2] = segs(raizB, l1b);
  const fk = (t1: number, t2: number, largo1: number): P =>
    [fin[0] + l2 * Math.cos(t1) + largo1 * Math.cos(t2), fin[1] + l2 * Math.sin(t1) + largo1 * Math.sin(t2)];
  const ra = fk(a1, a2, l1);
  const rb = fk(b1, b2, l1b);
  const r = fk(mezclaAngulo(a1, b1, s), mezclaAngulo(a2, b2, s), l1s);
  // Corrección para que los extremos coincidan con lo dibujado aunque el miembro no llegue justo.
  return [
    r[0] + (raizA[0] - ra[0]) * (1 - s) + (raizB[0] - rb[0]) * s,
    r[1] + (raizA[1] - ra[1]) * (1 - s) + (raizB[1] - rb[1]) * s,
  ];
}

export function mezclaLado(a: PoseLado, b: PoseLado, s: number, d: Doblez = {}): Required<Omit<PoseLado, 'ancho' | 'anchoL' | 'curva'>> {
  const codo = d.codo ?? 1;
  const rodilla = d.rodilla ?? -1;
  const t = mezcla(a.t, b.t, s);
  let c = mezclaP(a.c, b.c, s);
  if (!fijo(a.c, b.c)) {
    // El cuerpo se mueve desde lo que está fijo: un pie apoyado o, si cuelga, las manos.
    const pieFijo = fijo(a.pie, b.pie) ? a.pie : fijo(a.pieL ?? a.pie, b.pieL ?? b.pie) ? (a.pieL ?? a.pie) : null;
    if (pieFijo) {
      c = mezclaRaiz(a.c, b.c, pieFijo, L.muslo, L.tibia, rodilla, s);
    } else if (fijo(a.mano, b.mano)) {
      const hombro = mezclaRaiz(mas(a.c, dir(a.t), L.tronco), mas(b.c, dir(b.t), L.tronco), a.mano, L.brazo, L.antebrazo, codo, s);
      c = mas(hombro, dir(t), -L.tronco);
    }
  }
  const hombros = [mas(a.c, dir(a.t), L.tronco), mas(b.c, dir(b.t), L.tronco), mas(c, dir(t), L.tronco)];
  const mano = (fa: P, fb: P): P => d.recto
    ? mezclaP(fa, fb, s)
    : mezclaMiembro(hombros[0], fa, hombros[1], fb, hombros[2], L.brazo, L.antebrazo, codo, s);
  const pie = (fa: P, fb: P): P => mezclaMiembro(a.c, fa, b.c, fb, c, L.muslo, L.tibia, rodilla, s);
  return {
    c, t,
    h: mezcla(a.h ?? 0, b.h ?? 0, s),
    mano: mano(a.mano, b.mano),
    manoL: mano(a.manoL ?? a.mano, b.manoL ?? b.mano),
    pie: pie(a.pie, b.pie),
    pieL: pie(a.pieL ?? a.pie, b.pieL ?? b.pie),
    pa: mezcla(a.pa ?? 90, b.pa ?? 90, s),
    paL: mezcla(a.paL ?? a.pa ?? 90, b.paL ?? b.pa ?? 90, s),
  };
}

const espejo = (c: P, p: P): P => [2 * c[0] - p[0], p[1]];

export function mezclaFrente(a: PoseFrente, b: PoseFrente, s: number, d: Doblez = {}): Required<Omit<PoseFrente, 'fondo' | 'curva'>> {
  const codo = d.codo ?? 1;
  const rodilla = d.rodilla ?? -1;
  const fm = mezcla(a.fm ?? 1, b.fm ?? 1, s);
  // Hombros y caderas del dibujo de frente (como en formas()); k = 1 lado derecho de la imagen.
  const hombro = (q: P, k: number): P => [q[0] + k * L.hombros, q[1] - L.tronco];
  const cadera = (q: P, k: number): P => [q[0] + k * L.caderas, q[1]];
  let c = mezclaP(a.c, b.c, s);
  if (!fijo(a.c, b.c)) {
    // Como de lado: desde el pie apoyado o, si cuelga, desde la mano agarrada.
    if (fijo(a.pie, b.pie)) {
      const cd = mezclaRaiz(cadera(a.c, 1), cadera(b.c, 1), a.pie, L.muslo * (a.fm ?? 1), L.tibia, rodilla, s, L.muslo * (b.fm ?? 1), L.muslo * fm);
      c = [cd[0] - L.caderas, cd[1]];
    } else if (fijo(a.mano, b.mano)) {
      const hd = mezclaRaiz(hombro(a.c, 1), hombro(b.c, 1), a.mano, L.brazo, L.antebrazo, codo, s);
      c = [hd[0] - L.hombros, hd[1] + L.tronco];
    }
  }
  // Si las dos mitades hacen lo mismo, el cuerpo sube y baja sin irse hacia un lado.
  if (![a.manoI, b.manoI, a.pieI, b.pieI].some(Boolean)) c = [mezcla(a.c[0], b.c[0], s), c[1]];
  const mano = (fa: P, fb: P, k: 1 | -1): P => d.recto
    ? mezclaP(fa, fb, s)
    : mezclaMiembro(hombro(a.c, k), fa, hombro(b.c, k), fb, hombro(c, k), L.brazo, L.antebrazo, (k * codo) as 1 | -1, s);
  const pie = (fa: P, fb: P, k: 1 | -1): P =>
    mezclaMiembro(cadera(a.c, k), fa, cadera(b.c, k), fb, cadera(c, k), L.muslo * fm, L.tibia, (k * rodilla) as 1 | -1, s);
  return {
    c,
    mano: mano(a.mano, b.mano, 1),
    manoI: mano(a.manoI ?? espejo(a.c, a.mano), b.manoI ?? espejo(b.c, b.mano), -1),
    pie: pie(a.pie, b.pie, 1),
    pieI: pie(a.pieI ?? espejo(a.c, a.pie), b.pieI ?? espejo(b.c, b.pie), -1),
    fm,
  };
}

const resta = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
const cruz = (a: P, b: P) => a[0] * b[1] - a[1] * b[0];
const unit = (a: P): P => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
/** Normal «izquierda» del segmento a→b. */
const normal = (a: P, b: P): P => { const u = unit(resta(b, a)); return [-u[1], u[0]]; };

/**
 * Vientre de un músculo a lo largo del segmento a→b, entre las fracciones s0 y s1: un huso que
 * se ensancha hasta `ancho` y se desplaza `sesgo` hacia la normal (negativo, al otro lado).
 */
function huso(a: P, b: P, s0: number, s1: number, ancho: number, sesgo: number): P[] {
  const n = normal(a, b);
  const N = 9;
  const ida: P[] = [];
  const vuelta: P[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const q = mezclaP(a, b, s0 + (s1 - s0) * u);
    const k = Math.pow(Math.sin(Math.PI * u), 0.75);
    const off = sesgo * k;
    const half = (ancho / 2) * k;
    ida.push(mas(q, n, off + half));
    vuelta.push(mas(q, n, off - half));
  }
  return [...ida, ...vuelta.reverse()];
}

/** Lado (1 o -1, según la normal de a→b) hacia el que queda `p`; si está casi en línea, `defecto`. */
function ladoDe(a: P, b: P, p: P, defecto: number): number {
  const u = unit(resta(b, a));
  const w = resta(p, a);
  const c = cruz(u, w) / (Math.hypot(w[0], w[1]) || 1);
  return Math.abs(c) > 0.12 ? Math.sign(c) : defecto;
}

/** Silueta del tronco de frente: hombros anchos y cintura estrecha. */
function torsoFrente(x: number, hy: number): P[] {
  const lado: P[] = [[6, hy - 6], [13, hy - 3.5], [18.5, hy + 1], [19.5, hy + 7], [17.5, hy + 15], [13, hy + 32], [12.6, hy + 40], [13.4, hy + 48], [9, hy + 51]];
  const der = lado.map(([d, y]): P => [x + d, y]);
  const izq = lado.map(([d, y]): P => [x - d, y]).reverse();
  return [...der, ...izq];
}

/** Ojos de Mancu: la mancuerna del icono (dos discos y la barra), sin pupilas. */
function ojos(centro: P, adelante: P, arriba: P, r: number, perfil: boolean): Forma[] {
  const d = r * 0.3;
  const [e1, e2]: P[] = perfil
    ? [mas(mas(centro, adelante, -0.06 * r), arriba, 0.12 * r), mas(mas(centro, adelante, 0.62 * r), arriba, 0.12 * r)]
    : [mas(mas(centro, adelante, -0.42 * r), arriba, 0.1 * r), mas(mas(centro, adelante, 0.42 * r), arriba, 0.1 * r)];
  return [
    { t: 'linea', a: e1, b: e2, w: r * 0.24, c: 'ojo' },
    { t: 'circulo', p: e1, r: d, c: 'ojo' },
    { t: 'circulo', p: e2, r: perfil ? d * 0.92 : d, c: 'ojo' },
  ];
}

/** Formas de la figura en la fase `s` (0 = postura inicial, 1 = final). `activos`: músculos a iluminar. */
export function formas(v: Variante, s: number, activos: readonly MusculoFigura[] = []): Forma[] {
  const r: Forma[] = [];
  const m = (id: MusculoFigura, p: P[]): Forma => ({ t: 'poli', p, c: activos.includes(id) ? 'activo' : 'musculo' });
  if (!v.sinSuelo) r.push({ t: 'linea', a: [8, SUELO + 3], b: [192, SUELO + 3], w: 2, c: 'aparato' });
  r.push(...(v.aparato ?? []));
  const codo = v.codo ?? 1;
  // Por defecto, de lado las rodillas se doblan hacia delante (hacia la punta del pie) y de
  // frente se abren hacia fuera.
  const rodilla = v.rodilla ?? -1;
  let manos: P[];
  let hombro: P;
  let cadera: P;
  let pies: P[];

  if (v.vista === 'lado') {
    const p = mezclaLado(v.a, v.b, s, v);
    cadera = p.c;
    hombro = mas(p.c, dir(p.t), L.tronco);
    const cabeza = mas(hombro, dir(p.t + p.h), L.cuello + L.cabeza);
    const [cl, ml] = ik(hombro, p.manoL, L.brazo, L.antebrazo, codo);
    const [rl, tl] = ik(p.c, p.pieL, L.muslo, L.tibia, rodilla);
    const [cc, mn] = ik(hombro, p.mano, L.brazo, L.antebrazo, codo);
    const [rc, tc] = ik(p.c, p.pie, L.muslo, L.tibia, rodilla);
    const punta = mas(tc, dir(p.pa), L.pie);
    // Mira hacia donde apunta el pecho (90° por delante del tronco).
    const adelante = dir(p.t - 90);
    // Lado lejano detrás, más claro y sin detalle.
    r.push(
      { t: 'linea', a: p.c, b: rl, w: 11, c: 'lejos' }, { t: 'linea', a: rl, b: tl, w: 9, c: 'lejos' },
      { t: 'linea', a: tl, b: mas(tl, dir(p.paL), L.pie), w: 7, c: 'lejos' },
      { t: 'linea', a: hombro, b: cl, w: 9, c: 'lejos' }, { t: 'linea', a: cl, b: ml, w: 7, c: 'lejos' },
    );
    // Silueta.
    r.push(
      { t: 'linea', a: hombro, b: cabeza, w: 9, c: 'cuerpo' },
      { t: 'linea', a: p.c, b: hombro, w: 18, c: 'cuerpo' },
      { t: 'poli', p: huso(p.c, hombro, 0.25, 1.02, 9, 0), c: 'cuerpo' },
      { t: 'linea', a: p.c, b: rc, w: 12, c: 'cuerpo' }, { t: 'linea', a: rc, b: tc, w: 9, c: 'cuerpo' },
      { t: 'linea', a: tc, b: punta, w: 7, c: 'cuerpo' },
    );
    // Tronco: pecho y abdominales delante, dorsal detrás.
    const delante = ladoDe(p.c, hombro, mas(p.c, adelante, 10), 1);
    r.push(
      m('espalda', huso(p.c, hombro, 0.36, 0.98, 10, -delante * 5)),
      m('pecho', huso(p.c, hombro, 0.6, 1, 10, delante * 5)),
      m('core', huso(p.c, hombro, 0.1, 0.3, 5.5, delante * 4.6)),
      m('core', huso(p.c, hombro, 0.32, 0.5, 5.5, delante * 4.6)),
    );
    // Pierna cercana: el femoral queda del lado al que se dobla la rodilla.
    const atrasMuslo = ladoDe(p.c, rc, tc, -ladoDe(p.c, rc, mas(p.c, adelante, 10), 1));
    const atrasTibia = -ladoDe(rc, tc, punta, 1);
    r.push(
      m('cuadriceps', huso(p.c, rc, 0.12, 0.96, 7, -atrasMuslo * 2.8)),
      m('femoral', huso(p.c, rc, 0.3, 0.94, 6, atrasMuslo * 2.8)),
      m('gluteo', huso(p.c, rc, -0.12, 0.36, 10, atrasMuslo * 4)),
      m('tibial', huso(rc, tc, 0.1, 0.72, 3, -atrasTibia * 1.8)),
      m('gemelo', huso(rc, tc, 0.06, 0.62, 6.5, atrasTibia * 2.6)),
    );
    // Brazo cercano, encima de todo: el bíceps queda del lado al que se dobla el codo.
    const flexor = ladoDe(hombro, cc, mn, ladoDe(hombro, cc, mas(hombro, adelante, 10), 1));
    r.push(
      { t: 'linea', a: hombro, b: cc, w: 9, c: 'cuerpo' }, { t: 'linea', a: cc, b: mn, w: 7.5, c: 'cuerpo' },
      { t: 'circulo', p: mn, r: 4.4, c: 'cuerpo' },
      m('biceps', huso(hombro, cc, 0.22, 0.96, 4.4, flexor * 2.6)),
      m('triceps', huso(hombro, cc, 0.14, 0.86, 4.4, -flexor * 2.6)),
      m('antebrazo', huso(cc, mn, 0.04, 0.68, 5.6, flexor * 0.8)),
      m('hombro', huso(hombro, cc, -0.25, 0.42, 11, 0)),
      { t: 'circulo', p: cabeza, r: L.cabeza, c: 'cuerpo' },
      ...ojos(cabeza, dir(p.t + p.h - 90), dir(p.t + p.h), L.cabeza, true),
    );
    manos = [mn, ml];
    pies = [tc, tl];
  } else {
    const p = mezclaFrente(v.a, v.b, s, v);
    cadera = p.c;
    hombro = [p.c[0], p.c[1] - L.tronco];
    const [x, hy] = hombro;
    const hd: P = [x + L.hombros, hy];
    const hi: P = [x - L.hombros, hy];
    const cd: P = [x + L.caderas, p.c[1]];
    const ci: P = [x - L.caderas, p.c[1]];
    const [cod, md] = ik(hd, p.mano, L.brazo, L.antebrazo, codo);
    const [coi, mi] = ik(hi, p.manoI, L.brazo, L.antebrazo, (-codo) as 1 | -1);
    const [rd, td] = ik(cd, p.pie, L.muslo * p.fm, L.tibia, rodilla);
    const [ri, ti] = ik(ci, p.pieI, L.muslo * p.fm, L.tibia, (-rodilla) as 1 | -1);
    const cabeza: P = [x, hy - L.cuello - L.cabeza];
    // Silueta.
    r.push(
      { t: 'linea', a: cd, b: rd, w: 12, c: 'cuerpo' }, { t: 'linea', a: rd, b: td, w: 9, c: 'cuerpo' },
      { t: 'linea', a: ci, b: ri, w: 12, c: 'cuerpo' }, { t: 'linea', a: ri, b: ti, w: 9, c: 'cuerpo' },
      { t: 'linea', a: td, b: [td[0] + 5, td[1] + 1], w: 7, c: 'cuerpo' },
      { t: 'linea', a: ti, b: [ti[0] - 5, ti[1] + 1], w: 7, c: 'cuerpo' },
      { t: 'linea', a: cabeza, b: [x, hy], w: 9, c: 'cuerpo' },
      { t: 'poli', p: torsoFrente(x, hy), c: 'cuerpo' },
      { t: 'circulo', p: cabeza, r: L.cabeza, c: 'cuerpo' },
    );
    // Tronco: trapecios, pectorales, dorsales por los costados, abdominales (2 × 3) y oblicuos.
    for (const k of [1, -1]) {
      const X = (d: number) => x + k * d;
      r.push(
        m('espalda', [[X(3.5), hy - 9], [X(9), hy - 4], [X(15), hy - 1.5], [X(9), hy - 0.5], [X(3.5), hy - 1]]),
        m('espalda', [[X(16.5), hy + 9], [X(17.5), hy + 14], [X(13.5), hy + 30], [X(11.8), hy + 31], [X(13.2), hy + 18]]),
        m('pecho', [[X(1.2), hy + 1], [X(9), hy + 0.5], [X(15.5), hy + 2.5], [X(16), hy + 7], [X(13), hy + 12.5], [X(8), hy + 14.5], [X(2.5), hy + 14], [X(1.2), hy + 11]]),
        m('core', [[X(10.5), hy + 18], [X(12), hy + 26], [X(10.3), hy + 38], [X(8.6), hy + 36], [X(8.6), hy + 22]]),
      );
      for (let i = 0; i < 3; i++) {
        const lx = k > 0 ? x + 0.8 : x - 7;
        r.push({ t: 'rect', x: lx, y: hy + 17.5 + i * 7.6, w: 6.2, h: 6.4 + (i === 2 ? 1.5 : 0), r: 2.4, c: activos.includes('core') ? 'activo' : 'musculo' });
      }
    }
    // Piernas: cuádriceps delante, aductores por dentro, glúteo medio por fuera de la cadera, gemelos.
    for (const [c, rr, t, dentro] of [[cd, rd, td, -1], [ci, ri, ti, 1]] as [P, P, P, number][]) {
      const n = normal(c, rr)[0] >= 0 ? 1 : -1; // normal que apunta a la derecha de la imagen
      const haciaDentro = dentro * n;
      r.push(
        m('gluteo', huso(c, rr, -0.2, 0.3, 4.5, -haciaDentro * 4.4)),
        m('cuadriceps', huso(c, rr, 0.08, 0.84, 7.6, -haciaDentro * 1.2)),
        m('cuadriceps', huso(c, rr, 0.55, 0.97, 5, haciaDentro * 2.4)),
        m('aductores', huso(c, rr, 0.02, 0.5, 4.2, haciaDentro * 3.8)),
        m('gemelo', huso(rr, t, 0.06, 0.6, 7, 0)),
      );
    }
    // Brazos: deltoides, bíceps por delante, tríceps asomando por fuera, antebrazo.
    for (const [h, c, mano, fuera] of [[hd, cod, md, 1], [hi, coi, mi, -1]] as [P, P, P, number][]) {
      const n = normal(h, c)[0] >= 0 ? 1 : -1;
      r.push(
        { t: 'linea', a: h, b: c, w: 9, c: 'cuerpo' }, { t: 'linea', a: c, b: mano, w: 7.5, c: 'cuerpo' },
        { t: 'circulo', p: mano, r: 4.4, c: 'cuerpo' },
        m('triceps', huso(h, c, 0.2, 0.86, 3, fuera * n * 3.2)),
        m('biceps', huso(h, c, 0.3, 0.96, 5.4, -fuera * n * 0.9)),
        m('antebrazo', huso(c, mano, 0.04, 0.68, 5.8, 0)),
        m('hombro', huso(h, c, -0.22, 0.4, 10.5, fuera * n * 0.6)),
      );
    }
    r.push(...ojos(cabeza, [1, 0], [0, -1], L.cabeza, false));
    manos = [md, mi];
    pies = [td, ti];
  }

  if (v.cable) {
    const destino = v.cableA === 'pies' ? pies[0] : manos[0];
    r.splice(1, 0, { t: 'linea', a: v.cable, b: destino, w: 2, c: 'cable' });
    r.push({ t: 'circulo', p: v.cable, r: 4, c: 'aparato' });
  }
  if (v.objeto) r.push(...objeto(v.objeto, { manos, hombro, cadera, pies }, v.vista));
  return r;
}

function objeto(
  { tipo, en = 'manos', r: radio = 13, d = [0, 0] }: NonNullable<Comun['objeto']>,
  p: { manos: P[]; hombro: P; cadera: P; pies: P[] },
  vista: 'lado' | 'frente',
): Forma[] {
  const base = en === 'cadera' ? p.cadera : en === 'hombro' ? p.hombro : en === 'pies' ? p.pies[0] : p.manos[0];
  const punto = mas(base, d);
  switch (tipo) {
    case 'disco':
      return [{ t: 'circulo', p: punto, r: radio, c: 'objeto' }];
    case 'barra':
      // De frente: barra de lado a lado entre las manos.
      if (vista === 'frente') {
        const [a, b] = p.manos;
        return [{ t: 'linea', a: [Math.min(a[0], b[0]) - 18, a[1]], b: [Math.max(a[0], b[0]) + 18, b[1]], w: 5, c: 'objeto' }];
      }
      return [{ t: 'circulo', p: punto, r: radio, c: 'objeto' }];
    case 'mancuerna': {
      const puntos = en === 'manos' ? (vista === 'frente' ? p.manos : [p.manos[0]]) : [punto];
      return puntos.flatMap((q) => [
        { t: 'linea', a: [q[0] - 7, q[1]], b: [q[0] + 7, q[1]], w: 4, c: 'objeto' } as Forma,
        { t: 'rect', x: q[0] - 10, y: q[1] - 6, w: 5, h: 12, r: 2, c: 'objeto' } as Forma,
        { t: 'rect', x: q[0] + 5, y: q[1] - 6, w: 5, h: 12, r: 2, c: 'objeto' } as Forma,
      ]);
    }
    case 'agarre': {
      const puntos = vista === 'frente' && en === 'manos' ? p.manos : [punto];
      return puntos.map((q) => ({ t: 'linea', a: [q[0], q[1] - 7], b: [q[0], q[1] + 7], w: 5, c: 'objeto' }) as Forma);
    }
    case 'rueda':
      return [{ t: 'circulo', p: [punto[0], punto[1] - 2], r: 9, c: 'objeto' }];
    case 'plataforma':
      return [{ t: 'linea', a: [punto[0] + 8, punto[1] - 22], b: [punto[0] + 8, punto[1] + 14], w: 6, c: 'objeto' }];
    case 'almohadilla':
      return [{ t: 'circulo', p: punto, r: 7, c: 'objeto' }];
  }
}
