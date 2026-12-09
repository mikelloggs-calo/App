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
const L = { tronco: 46, cuello: 5, cabeza: 9, brazo: 27, antebrazo: 25, muslo: 36, tibia: 35, pie: 11, hombros: 15, caderas: 8 };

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
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; c: Capa };

/** Capas de color: cuerpo, miembros del lado lejano, objeto (pesas), aparato fijo y suelo. */
export type Capa = 'cuerpo' | 'lejos' | 'objeto' | 'aparato' | 'cable';

interface Comun {
  /** Signo de la flexión de codos y rodillas (cambia hacia dónde se doblan). */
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
const dir = (a: number): P => [Math.sin(a * R), Math.cos(a * R)];
const mas = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k];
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

function mezclaLado(a: PoseLado, b: PoseLado, s: number): Required<PoseLado> {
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

function mezclaFrente(a: PoseFrente, b: PoseFrente, s: number): Required<PoseFrente> {
  return {
    c: mezclaP(a.c, b.c, s),
    mano: mezclaP(a.mano, b.mano, s),
    manoI: mezclaP(a.manoI ?? espejo(a.c, a.mano), b.manoI ?? espejo(b.c, b.mano), s),
    pie: mezclaP(a.pie, b.pie, s),
    pieI: mezclaP(a.pieI ?? espejo(a.c, a.pie), b.pieI ?? espejo(b.c, b.pie), s),
    fm: mezcla(a.fm ?? 1, b.fm ?? 1, s),
  };
}

/** Formas de la figura en la fase `s` (0 = postura inicial, 1 = final). */
export function formas(v: Variante, s: number): Forma[] {
  const r: Forma[] = [];
  if (!v.sinSuelo) r.push({ t: 'linea', a: [8, SUELO + 3], b: [192, SUELO + 3], w: 2, c: 'aparato' });
  r.push(...(v.aparato ?? []));
  const codo = v.codo ?? 1;
  // De frente, por defecto las rodillas se abren hacia fuera.
  const rodilla = v.rodilla ?? (v.vista === 'frente' ? -1 : 1);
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
    const [cc, mc] = ik(hombro, p.mano, L.brazo, L.antebrazo, codo);
    const [rc, tc] = ik(p.c, p.pie, L.muslo, L.tibia, rodilla);
    // Lado lejano detrás, más claro.
    r.push(
      { t: 'linea', a: p.c, b: rl, w: 10, c: 'lejos' }, { t: 'linea', a: rl, b: tl, w: 9, c: 'lejos' },
      { t: 'linea', a: tl, b: mas(tl, dir(p.paL), L.pie), w: 7, c: 'lejos' },
      { t: 'linea', a: hombro, b: cl, w: 8, c: 'lejos' }, { t: 'linea', a: cl, b: ml, w: 7, c: 'lejos' },
    );
    r.push(
      { t: 'linea', a: p.c, b: hombro, w: 15, c: 'cuerpo' },
      { t: 'circulo', p: cabeza, r: L.cabeza, c: 'cuerpo' },
      { t: 'linea', a: p.c, b: rc, w: 11, c: 'cuerpo' }, { t: 'linea', a: rc, b: tc, w: 10, c: 'cuerpo' },
      { t: 'linea', a: tc, b: mas(tc, dir(p.pa), L.pie), w: 8, c: 'cuerpo' },
      { t: 'linea', a: hombro, b: cc, w: 9, c: 'cuerpo' }, { t: 'linea', a: cc, b: mc, w: 8, c: 'cuerpo' },
    );
    manos = [mc, ml];
    pies = [tc, tl];
  } else {
    const p = mezclaFrente(v.a, v.b, s);
    cadera = p.c;
    hombro = [p.c[0], p.c[1] - L.tronco];
    const hd: P = [p.c[0] + L.hombros, hombro[1]];
    const hi: P = [p.c[0] - L.hombros, hombro[1]];
    const cd: P = [p.c[0] + L.caderas, p.c[1]];
    const ci: P = [p.c[0] - L.caderas, p.c[1]];
    const [cod, md] = ik(hd, p.mano, L.brazo, L.antebrazo, codo);
    const [coi, mi] = ik(hi, p.manoI, L.brazo, L.antebrazo, (-codo) as 1 | -1);
    const [rd, td] = ik(cd, p.pie, L.muslo * p.fm, L.tibia, rodilla);
    const [ri, ti] = ik(ci, p.pieI, L.muslo * p.fm, L.tibia, (-rodilla) as 1 | -1);
    r.push(
      { t: 'linea', a: cd, b: rd, w: 11, c: 'cuerpo' }, { t: 'linea', a: rd, b: td, w: 10, c: 'cuerpo' },
      { t: 'linea', a: ci, b: ri, w: 11, c: 'cuerpo' }, { t: 'linea', a: ri, b: ti, w: 10, c: 'cuerpo' },
      { t: 'linea', a: td, b: [td[0] + 5, td[1] + 1], w: 8, c: 'cuerpo' },
      { t: 'linea', a: ti, b: [ti[0] - 5, ti[1] + 1], w: 8, c: 'cuerpo' },
      { t: 'rect', x: p.c[0] - L.hombros - 2, y: hombro[1] - 4, w: 2 * L.hombros + 4, h: L.tronco + 6, r: 9, c: 'cuerpo' },
      { t: 'circulo', p: [p.c[0], hombro[1] - L.cuello - L.cabeza], r: L.cabeza, c: 'cuerpo' },
      { t: 'linea', a: hd, b: cod, w: 9, c: 'cuerpo' }, { t: 'linea', a: cod, b: md, w: 8, c: 'cuerpo' },
      { t: 'linea', a: hi, b: coi, w: 9, c: 'cuerpo' }, { t: 'linea', a: coi, b: mi, w: 8, c: 'cuerpo' },
    );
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
