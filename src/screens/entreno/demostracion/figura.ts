// Figura animada de los ejercicios: un esqueleto sencillo (de lado o de frente) que va de una
// postura inicial a una final y vuelve. Cada postura dice dónde están la cadera, el tronco, las
// manos y los pies; codos y rodillas se calculan solos (cinemática inversa de dos segmentos), así
// las manos siguen en la barra y los pies en el suelo durante todo el movimiento.
//
// Todo es geometría pura: devuelve una lista de formas que pinta Demostracion.tsx (y las pruebas).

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
}

export type Objeto = 'disco' | 'mancuerna' | 'agarre' | 'barra' | 'rueda' | 'plataforma' | 'almohadilla';
type Anclaje = 'manos' | 'cadera' | 'hombro' | 'pies';

export type Forma =
  | { t: 'linea'; a: P; b: P; w: number; c: Capa }
  | { t: 'circulo'; p: P; r: number; c: Capa }
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; c: Capa }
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

interface Comun {
  /** Signo de la flexión de codos y rodillas (cambia hacia dónde se doblan; rodillas: -1 por defecto, hacia delante). */
  codo?: 1 | -1;
  rodilla?: 1 | -1;
  /** Partes fijas: banco, asiento, barra de dominadas… */
  aparato?: Forma[];
  /** Qué se mueve con el cuerpo y dónde va. */
  objeto?: { tipo: Objeto; en?: Anclaje; r?: number; d?: P };
  /** Punto fijo del que sale un cable hasta las manos (o los pies). */
  cable?: P;
  cableA?: 'manos' | 'pies';
  /** Segundos de una repetición completa (ida y vuelta). */
  ritmo?: number;
  /** Sin suelo (colgado). */
  sinSuelo?: boolean;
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

/** Avance suave de ida y vuelta, con una breve pausa en cada extremo. `u` en [0, 1). */
export function fase(u: number): number {
  const x = u < 0.5 ? u * 2 : 2 - u * 2;
  const y = Math.min(1, Math.max(0, (x - 0.08) / 0.84));
  return y * y * (3 - 2 * y);
}

export function mezclaLado(a: PoseLado, b: PoseLado, s: number): Required<PoseLado> {
  return {
    c: mezclaP(a.c, b.c, s),
    t: mezcla(a.t, b.t, s),
    h: mezcla(a.h ?? 0, b.h ?? 0, s),
    mano: mezclaP(a.mano, b.mano, s),
    manoL: mezclaP(a.manoL ?? a.mano, b.manoL ?? b.mano, s),
    pie: mezclaP(a.pie, b.pie, s),
    pieL: mezclaP(a.pieL ?? a.pie, b.pieL ?? b.pie, s),
    pa: mezcla(a.pa ?? 90, b.pa ?? 90, s),
    paL: mezcla(a.paL ?? a.pa ?? 90, b.paL ?? b.pa ?? 90, s),
  };
}

const espejo = (c: P, p: P): P => [2 * c[0] - p[0], p[1]];

export function mezclaFrente(a: PoseFrente, b: PoseFrente, s: number): Required<PoseFrente> {
  return {
    c: mezclaP(a.c, b.c, s),
    mano: mezclaP(a.mano, b.mano, s),
    manoI: mezclaP(a.manoI ?? espejo(a.c, a.mano), b.manoI ?? espejo(b.c, b.mano), s),
    pie: mezclaP(a.pie, b.pie, s),
    pieI: mezclaP(a.pieI ?? espejo(a.c, a.pie), b.pieI ?? espejo(b.c, b.pie), s),
    fm: mezcla(a.fm ?? 1, b.fm ?? 1, s),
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
    const p = mezclaLado(v.a, v.b, s);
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
    const p = mezclaFrente(v.a, v.b, s);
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
