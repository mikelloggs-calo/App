// Mancu en 3D: pasa las mismas posturas de las animaciones 2D (figura.ts) a un esqueleto en el
// espacio, en metros, más el material (barra, mancuernas, banco…) como piezas sencillas.
// Geometría pura (sin WebGL): la usa motor3d.ts para pintar y las pruebas para comprobarla.
//
// Ejes: x a la derecha de Mancu… vista desde delante, y arriba, z hacia delante. Suelo en y = 0.
// De lado, la x del dibujo pasa a ser la z (Mancu mira hacia +z) y la profundidad se inventa
// con anchos fijos (hombros, caderas, manos). De frente, la x del dibujo es la x y la profundidad
// sale del escorzo del muslo y de no atravesar el cuerpo con las manos.

import { L, SUELO, dir, ik, mas, mezclaFrente, mezclaLado, type Forma, type MusculoFigura, type P, type Variante } from './figura.ts';

export type V3 = [number, number, number];

/** Metros por unidad del dibujo 2D (el tronco de 46 unidades mide ~0,52 m). */
const K = 0.0112;
/** El tobillo apoyado (y = SUELO - 4 en 2D) queda a 6,6 cm del suelo, como en la malla. */
const Y0 = 0.021;

/**
 * Longitudes en 3D: brazo, antebrazo (hasta el centro de la mano), muslo y tibia. Brazo y
 * antebrazo suman el alcance del dibujo (0,56 m) a partes iguales, como una persona (la malla de
 * Mancu, modelo/mancu.py, se estira a estas medidas); hombros, caderas y tobillos van donde los tiene la malla.
 */
export const LARGO = { brazo: 0.28, antebrazo: 0.28, muslo: L.muslo * K, tibia: L.tibia * K, tronco: L.tronco * K };
/** Del cuello (arriba del tronco) a los hombros y de la pelvis a las caderas. */
export const HOMBRO = { bajo: 0.095, ancho: 0.2 };
export const CADERA = { bajo: 0.018, ancho: 0.098 };
/** De la muñeca al centro de la mano. */
export const MANO = 0.065;

export interface Pose3D {
  pelvis: V3;
  /** Base del cuello, arriba del tronco. */
  cuello: V3;
  /** Hacia dónde mira el pecho. */
  adelante: V3;
  cabezaArriba: V3;
  cabezaAdelante: V3;
  /** [derecha (+x), izquierda]. */
  hombro: [V3, V3];
  codo: [V3, V3];
  /** Centro de la mano. */
  mano: [V3, V3];
  cadera: [V3, V3];
  rodilla: [V3, V3];
  tobillo: [V3, V3];
  /** Dirección del pie (de talón a punta). */
  pie: [V3, V3];
}

/** Material: cápsulas (barras, cables, postes), cajas (bancos, asientos) y discos (cilindros). */
export interface Equipo3D {
  capsulas: { a: V3; b: V3; r: number }[];
  /** Caja: centro, eje largo `u`, eje de fondo `e` y medias medidas (largo, grosor, fondo). */
  cajas: { c: V3; u: V3; e: V3; h: V3 }[];
  /** Cilindro: centro, eje, radio y medio grosor. */
  discos: { c: V3; e: V3; r: number; h: number }[];
}

export const MAX = { capsulas: 12, cajas: 8, discos: 8 } as const;

// ---- Vectores
export const suma = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const resta = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const por = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const punto = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const largo = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const unidad = (a: V3): V3 => por(a, 1 / (largo(a) || 1));
export const cruz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const medio = (a: V3, b: V3): V3 => por(suma(a, b), 0.5);

/** Cinemática inversa en 3D: de `a` hacia `t` con dos segmentos; la articulación se dobla hacia `polo`. */
export function ik3(a: V3, t: V3, l1: number, l2: number, polo: V3): [V3, V3] {
  const d = resta(t, a);
  const dist = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-4, largo(d)));
  const u = largo(d) > 1e-6 ? unidad(d) : [0, -1, 0] as V3;
  let n = resta(polo, a);
  n = resta(n, por(u, punto(n, u)));
  if (largo(n) < 1e-5) n = Math.abs(u[2]) < 0.9 ? cruz(u, [0, 0, 1]) : cruz(u, [1, 0, 0]);
  n = unidad(n);
  const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const m = suma(suma(a, por(u, x)), por(n, h));
  return [m, suma(m, por(unidad(resta(t, m)), l2))];
}

const ALTO = (y: number) => (SUELO - y) * K + Y0;
/** De lado: x del dibujo → z; `x` es el ancho (lateral). */
const deLado = (p: P, x: number): V3 => [x, ALTO(p[1]), (p[0] - 100) * K];
const dirLado = (d: P): V3 => [0, -d[1], d[0]];
/** De frente: x del dibujo → x; `z` es la profundidad. */
const deFrente = (p: P, z: number): V3 => [(p[0] - 100) * K, ALTO(p[1]), z];

/** Distancia aproximada al cuerpo (tronco y muslos), para que las manos no lo atraviesen. */
function dentroCuerpo(q: V3, pelvis: V3, cuello: V3, caderas: V3[], rodillas: V3[]): number {
  const cap = (a: V3, b: V3, r: number) => {
    const ba = resta(b, a);
    const h = Math.min(1, Math.max(0, punto(resta(q, a), ba) / (punto(ba, ba) || 1)));
    return largo(resta(q, suma(a, por(ba, h)))) - r;
  };
  return Math.min(
    cap(pelvis, cuello, 0.17),
    ...caderas.map((c, i) => cap(c, rodillas[i], 0.09)),
  );
}

/** Ancho de las manos (a cada lado del centro) según lo que sujetan, en las posturas de lado. */
function anchoManos(v: Variante): number {
  const o = v.objeto?.tipo;
  if (o === 'agarre' && v.cable) return 0.07;
  if (o === 'rueda') return 0.12;
  if (o === 'mancuerna') return 0.27;
  if (o === 'disco' || o === 'barra') return 0.26;
  return 0.23;
}

/** Esqueleto en 3D de la variante en la fase `s` (0 inicio, 1 final). */
export function pose3D(v: Variante, s: number): Pose3D {
  if (v.vista === 'lado') {
    const p = mezclaLado(v.a, v.b, s);
    const hombro2 = mas(p.c, dir(p.t), L.tronco);
    const pelvis = deLado(p.c, 0);
    const cuello = deLado(hombro2, 0);
    const arriba = unidad(resta(cuello, pelvis));
    const adelante = dirLado(dir(p.t - 90));
    const derecha = cruz(arriba, adelante);
    const codo = v.codo ?? 1;
    const rodilla = v.rodilla ?? -1;
    const hombros = [1, -1].map((k) => suma(resta(cuello, por(arriba, HOMBRO.bajo)), por(derecha, k * HOMBRO.ancho))) as [V3, V3];
    const caderas = [1, -1].map((k) => suma(resta(pelvis, por(arriba, CADERA.bajo)), por(derecha, k * CADERA.ancho))) as [V3, V3];
    // Se mira desde la izquierda de Mancu: la mano y el pie «cercanos» del dibujo son los izquierdos.
    const manos2: [P, P] = [p.manoL, p.mano];
    const pies2: [P, P] = [p.pieL, p.pie];
    const pa: [number, number] = [p.paL, p.pa];
    const am = anchoManos(v);
    const codos: V3[] = [];
    const manos: V3[] = [];
    const rodillas: V3[] = [];
    const tobillos: V3[] = [];
    [1, -1].forEach((k, i) => {
      const mano = deLado(manos2[i], k * am);
      const [c2] = ik(hombro2, manos2[i], L.brazo, L.antebrazo, codo);
      const polo = deLado(c2, k * (Math.max(HOMBRO.ancho, am) + 0.08));
      const [c3, m3] = ik3(hombros[i], mano, LARGO.brazo, LARGO.antebrazo, polo);
      codos.push(c3); manos.push(m3);
      const tob = deLado(pies2[i], k * 0.12);
      // Polo: hacia el lado al que se dobla la rodilla en el dibujo, aunque allí vaya casi recta.
      const d2: P = [pies2[i][0] - p.c[0], pies2[i][1] - p.c[1]];
      const n2 = Math.hypot(d2[0], d2[1]) || 1;
      const polo2: P = [p.c[0] + d2[0] / 2 - (rodilla * d2[1] * 30) / n2, p.c[1] + d2[1] / 2 + (rodilla * d2[0] * 30) / n2];
      const [r3, t3] = ik3(caderas[i], tob, LARGO.muslo, LARGO.tibia, deLado(polo2, k * 0.15));
      rodillas.push(r3); tobillos.push(t3);
    });
    return {
      pelvis, cuello, adelante,
      cabezaArriba: dirLado(dir(p.t + p.h)), cabezaAdelante: dirLado(dir(p.t + p.h - 90)),
      hombro: hombros, codo: codos as [V3, V3], mano: manos as [V3, V3],
      cadera: caderas, rodilla: rodillas as [V3, V3], tobillo: tobillos as [V3, V3],
      pie: pa.map((a) => dirLado(dir(a))) as [V3, V3],
    };
  }

  const p = mezclaFrente(v.a, v.b, s);
  const pelvis = deFrente(p.c, 0);
  const cuello = suma(pelvis, [0, LARGO.tronco, 0]);
  const hombro2: P = [p.c[0], p.c[1] - L.tronco];
  const hombros: [V3, V3] = [suma(cuello, [HOMBRO.ancho, -HOMBRO.bajo, 0]), suma(cuello, [-HOMBRO.ancho, -HOMBRO.bajo, 0])];
  const caderas: [V3, V3] = [suma(pelvis, [CADERA.ancho, -CADERA.bajo, 0]), suma(pelvis, [-CADERA.ancho, -CADERA.bajo, 0])];
  const codo = v.codo ?? 1;
  const rodilla = v.rodilla ?? -1;
  // Rodillas: el dibujo encoge el muslo cuando va hacia delante (sentado); de ahí la profundidad.
  const fondoPie = LARGO.muslo * Math.sqrt(Math.max(0, 1 - p.fm * p.fm));
  const rodillas: V3[] = [];
  const tobillos: V3[] = [];
  ([[p.pie, 1], [p.pieI, -1]] as [P, number][]).forEach(([pie2, k], i) => {
    const tob = deFrente(pie2, fondoPie);
    // Las rodillas van hacia delante y un poco hacia fuera (más si el dibujo las abre).
    const polo = suma(caderas[i], [k * (rodilla === -1 ? 0.25 : 0.12), 0, 1]);
    const [r3, t3] = ik3(caderas[i], tob, LARGO.muslo, LARGO.tibia, polo);
    rodillas.push(r3); tobillos.push(t3);
  });
  const codos: V3[] = [];
  const manos: V3[] = [];
  ([[p.mano, 1], [p.manoI, -1]] as [P, number][]).forEach(([mano2, k], i) => {
    // Delante del cuerpo si el dibujo la pone encima del tronco o de los muslos.
    let mano = deFrente(mano2, 0.04);
    for (let n = 0; n < 30 && dentroCuerpo(mano, pelvis, cuello, caderas, rodillas) < 0.07; n++) mano = suma(mano, [0, 0, 0.02]);
    const hombroDibujo: P = [hombro2[0] + k * L.hombros, hombro2[1]];
    const [c2] = ik(hombroDibujo, mano2, L.brazo, L.antebrazo, (k * codo) as 1 | -1);
    const polo = deFrente(c2, mano[2] * 0.5 - 0.05);
    const [c3, m3] = ik3(hombros[i], mano, LARGO.brazo, LARGO.antebrazo, polo);
    codos.push(c3); manos.push(m3);
  });
  return {
    pelvis, cuello, adelante: [0, 0, 1], cabezaArriba: [0, 1, 0], cabezaAdelante: [0, 0, 1],
    hombro: hombros, codo: codos as [V3, V3], mano: manos as [V3, V3],
    cadera: caderas, rodilla: rodillas as [V3, V3], tobillo: tobillos as [V3, V3],
    pie: [unidad([0.2, 0, 1]), unidad([-0.2, 0, 1])],
  };
}

// ---- Material

const X: V3 = [1, 0, 0];
const Y: V3 = [0, 1, 0];
const Z: V3 = [0, 0, 1];

/** Barra con dos discos, de lado a lado (eje x), centrada en `c`. */
function barra(eq: Equipo3D, c: V3, rDisco: number) {
  eq.capsulas.push({ a: suma(c, [-0.72, 0, 0]), b: suma(c, [0.72, 0, 0]), r: 0.014 });
  if (rDisco > 0) for (const k of [1, -1]) eq.discos.push({ c: suma(c, [k * 0.5, 0, 0]), e: X, r: rDisco, h: 0.028 });
}

function mancuerna(eq: Equipo3D, c: V3, eje: V3) {
  eq.capsulas.push({ a: suma(c, por(eje, -0.08)), b: suma(c, por(eje, 0.08)), r: 0.014 });
  for (const k of [1, -1]) eq.discos.push({ c: suma(c, por(eje, k * 0.095)), e: eje, r: 0.05, h: 0.03 });
}

/** Una pieza fija del dibujo (banco, poste, asiento…) en 3D. */
function aparato(eq: Equipo3D, f: Forma, vista: 'lado' | 'frente') {
  const sube = (p: P, fondo: number) => (vista === 'lado' ? deLado(p, 0) : deFrente(p, fondo));
  const fondoEje: V3 = vista === 'lado' ? X : Z;
  if (f.t === 'linea') {
    if (vista === 'frente' || f.w < 6) {
      // Postes, barras y patas: cápsulas finas (de frente, un poco por detrás si son verticales).
      const vertical = Math.abs(f.a[0] - f.b[0]) < Math.abs(f.a[1] - f.b[1]);
      const fondo = vista === 'frente' && vertical && Math.abs(f.a[0] - 100) > 12 ? -0.05 : 0;
      eq.capsulas.push({ a: sube(f.a, fondo), b: sube(f.b, fondo), r: Math.max(0.014, (f.w * K) / 2) });
      return;
    }
    const a = sube(f.a, 0);
    const b = sube(f.b, 0);
    eq.cajas.push({ c: medio(a, b), u: unidad(resta(b, a)), e: fondoEje, h: [largo(resta(b, a)) / 2 + 0.02, (f.w * K) / 2, 0.17] });
    return;
  }
  if (f.t === 'rect') {
    const c: P = [f.x + f.w / 2, f.y + f.h / 2];
    if (vista === 'lado') eq.cajas.push({ c: deLado(c, 0), u: Z, e: X, h: [(f.w * K) / 2, (f.h * K) / 2, 0.17] });
    else eq.cajas.push({ c: deFrente(c, 0.1), u: X, e: Z, h: [(f.w * K) / 2, (f.h * K) / 2, 0.2] });
  }
}

/** Material de la variante en la fase `s`, colocado según la postura en 3D. */
export function equipo3D(v: Variante, s: number, pose: Pose3D = pose3D(v, s)): Equipo3D {
  const eq: Equipo3D = { capsulas: [], cajas: [], discos: [] };
  for (const f of v.aparato ?? []) aparato(eq, f, v.vista);
  const manos = medio(pose.mano[0], pose.mano[1]);
  const juntas = largo(resta(pose.mano[0], pose.mano[1])) < 0.3;
  if (v.cable) {
    const ancla = v.vista === 'lado' ? deLado(v.cable, 0) : deFrente(v.cable, 0);
    const pie = v.vista === 'lado' ? pose.tobillo[1] : pose.tobillo[0];
    const destino = v.cableA === 'pies' ? pie : juntas ? manos : v.vista === 'lado' ? pose.mano[1] : pose.mano[0];
    eq.capsulas.push({ a: ancla, b: destino, r: 0.006 });
    eq.discos.push({ c: ancla, e: v.vista === 'lado' ? X : Z, r: 0.045, h: 0.018 });
  }
  const o = v.objeto;
  if (!o) return eq;
  const d: V3 = o.d ? (v.vista === 'lado' ? [0, -o.d[1] * K, o.d[0] * K] : [o.d[0] * K, -o.d[1] * K, 0]) : [0, 0, 0];
  const en = o.en ?? 'manos';
  const base = en === 'cadera' ? suma(pose.pelvis, por(pose.adelante, 0.16))
    : en === 'hombro' ? suma(pose.cuello, por(pose.adelante, -0.02))
      : en === 'pies' ? (v.vista === 'lado' ? [0, pose.tobillo[1][1], pose.tobillo[1][2]] as V3 : medio(pose.tobillo[0], pose.tobillo[1]))
        : manos;
  const c = suma(base, d);
  const rDisco = o.r === 0 ? 0 : Math.min(0.225, (o.r ?? 13) * K * 1.5);
  switch (o.tipo) {
    case 'disco':
    case 'barra':
      if (v.vista === 'frente' && en === 'manos') {
        // De frente la barra va de mano a mano y sobresale; con discos solo si no es de polea.
        const ancho = Math.abs(pose.mano[0][0] - pose.mano[1][0]) / 2 + 0.2;
        eq.capsulas.push({ a: suma(manos, [-ancho, 0, 0]), b: suma(manos, [ancho, 0, 0]), r: 0.014 });
        if (!v.cable && rDisco > 0) for (const k of [1, -1]) eq.discos.push({ c: suma(manos, [k * (ancho - 0.05), 0, 0]), e: X, r: rDisco, h: 0.028 });
      } else {
        barra(eq, c, rDisco);
      }
      break;
    case 'mancuerna': {
      // De lado y en los empujes, el mango va de lado a lado; en las elevaciones, hacia delante.
      const eje = v.vista === 'frente' && (v.codo ?? 1) === -1 ? Z : X;
      if (en === 'manos') for (const m of pose.mano) mancuerna(eq, suma(m, d), eje);
      else mancuerna(eq, c, eje);
      break;
    }
    case 'agarre':
      for (const m of juntas && v.cable ? [manos] : pose.mano) eq.capsulas.push({ a: suma(m, [0, -0.07, 0]), b: suma(m, [0, 0.07, 0]), r: 0.017 });
      break;
    case 'rueda':
      eq.discos.push({ c: suma(c, [0, -0.02, 0]), e: X, r: 0.1, h: 0.035 });
      eq.capsulas.push({ a: suma(c, [-0.15, -0.02, 0]), b: suma(c, [0.15, -0.02, 0]), r: 0.014 });
      break;
    case 'plataforma': {
      // Plataforma de la prensa: una placa bajo los pies, perpendicular a la pierna.
      const pierna = unidad(resta(pose.tobillo[1], pose.cadera[1]));
      const centro = suma([0, c[1], c[2]], por(pierna, 0.11));
      eq.cajas.push({ c: centro, u: unidad(cruz(pierna, X)), e: X, h: [0.24, 0.02, 0.26] });
      break;
    }
    case 'almohadilla':
      if (v.vista === 'frente') {
        for (const m of pose.codo) eq.discos.push({ c: m, e: Z, r: 0.06, h: 0.1 });
      } else {
        eq.discos.push({ c: v.vista === 'lado' ? [0, c[1], c[2]] : c, e: X, r: 0.07, h: 0.17 });
      }
      break;
  }
  return eq;
}

// ---- Cámara

export interface Encuadre {
  objetivo: V3;
  distancia: number;
  /** Giro alrededor de Mancu (grados; 0 = de frente) y altura de la cámara (radianes). */
  giro: number;
  alto: number;
}

/** Músculos que se ven mejor por detrás. */
const DETRAS: MusculoFigura[] = ['espalda', 'gluteo', 'femoral', 'gemelo'];

/**
 * Encuadre fijo para toda la animación: abarca a Mancu y lo que sujeta en el inicio, la mitad y
 * el final; desde un lado ligeramente delante (o detrás si trabaja la espalda), más alto si está
 * tumbado. `aspecto` = ancho / alto del lienzo.
 */
export function encuadre(v: Variante, activos: readonly MusculoFigura[], aspecto = 1): Encuadre {
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  const meter = (q: V3, r: number) => {
    for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], q[i] - r); max[i] = Math.max(max[i], q[i] + r); }
  };
  let tumbado = false;
  for (const s of [0, 0.25, 0.5, 0.75, 1]) {
    const p = pose3D(v, s);
    const arriba = unidad(resta(p.cuello, p.pelvis));
    if (Math.abs(arriba[1]) < 0.6) tumbado = true;
    meter(p.pelvis, 0.16); meter(p.cuello, 0.18);
    meter(suma(p.cuello, por(arriba, 0.26)), 0.1);
    for (const q of [...p.hombro, ...p.codo, ...p.mano, ...p.rodilla]) meter(q, 0.08);
    for (const q of p.tobillo) meter(q, 0.09);
    if (v.objeto) {
      const eq = equipo3D({ ...v, aparato: undefined, cable: undefined }, s, p);
      for (const c of eq.capsulas) { meter(c.a, c.r); meter(c.b, c.r); }
      for (const d of eq.discos) meter(d.c, d.r * 0.7);
    }
  }
  const objetivo = medio(min, max);
  const radioSuelo = Math.hypot(max[0] - min[0], max[2] - min[2]) / 2;
  const mitadAlto = (max[1] - min[1]) / 2;
  // Campo de visión del shader: tan(medio ángulo) = 1 / 3,2 en vertical.
  const tanV = 1 / 3.2;
  const tanH = tanV * Math.min(1, aspecto);
  const distancia = 1.04 * Math.max(radioSuelo / tanH + radioSuelo * 0.6, mitadAlto / tanV + radioSuelo * 0.6, 1.2);
  const detras = activos.some((m) => DETRAS.includes(m)) && !activos.includes('pecho');
  const giro = v.vista === 'lado' ? (detras ? -125 : -58) : (detras ? 195 : 16);
  return { objetivo, distancia, giro, alto: tumbado ? 0.42 : 0.1 };
}

/** Cámara en el espacio para un encuadre. */
export function camara(e: Encuadre): V3 {
  const a = (e.giro * Math.PI) / 180;
  return [
    e.objetivo[0] + Math.sin(a) * Math.cos(e.alto) * e.distancia,
    e.objetivo[1] + Math.sin(e.alto) * e.distancia,
    e.objetivo[2] + Math.cos(a) * Math.cos(e.alto) * e.distancia,
  ];
}

// ---- Músculos (bits del shader)

/** Orden de los músculos en el shader (bit i = grupo i). */
export const GRUPOS: MusculoFigura[] = [
  'pecho', 'espalda', 'hombro', 'biceps', 'triceps', 'antebrazo', 'core',
  'gluteo', 'cuadriceps', 'femoral', 'aductores', 'gemelo', 'tibial',
];
export const bits = (activos: readonly MusculoFigura[]) => activos.reduce((b, m) => b | (1 << GRUPOS.indexOf(m)), 0);

// ---- Huesos para el shader

/**
 * Marco de un hueso a→b: columnas (lado, eje, flexión). La flexión apunta hacia `hacia` (o
 * `defecto` si el hueso está recto) y el lado siempre hacia fuera del cuerpo (`fuera`).
 */
export function marco(a: V3, b: V3, hacia: V3, defecto: V3, fuera: V3): number[] {
  const u = unidad(resta(b, a));
  let v = resta(hacia, a);
  v = resta(v, por(u, punto(v, u)));
  if (largo(v) < 0.02) v = resta(defecto, por(u, punto(defecto, u)));
  if (largo(v) < 1e-4) v = Math.abs(u[1]) < 0.9 ? resta(Y, por(u, u[1])) : resta(Z, por(u, u[2]));
  v = unidad(v);
  let w = cruz(u, v);
  if (punto(w, fuera) < 0) w = por(w, -1);
  return [...w, ...u, ...v];
}

/** Uniformes de los huesos: extremos (A, B) y marcos (M) de los 8 huesos, y los pies. */
export function huesos(p: Pose3D) {
  const arriba = unidad(resta(p.cuello, p.pelvis));
  let adelante = resta(p.adelante, por(arriba, punto(p.adelante, arriba)));
  adelante = unidad(adelante);
  const derecha = cruz(arriba, adelante);
  const A: number[] = [];
  const B: number[] = [];
  const M: number[] = [];
  const atras = por(adelante, -1);
  [0, 1].forEach((i) => {
    const fuera = por(derecha, i === 0 ? 1 : -1);
    // Muñeca: la mano queda MANO más allá.
    const ante = resta(p.mano[i], p.codo[i]);
    const muneca = suma(p.codo[i], por(unidad(ante), Math.max(0.05, largo(ante) - MANO)));
    A.push(...p.hombro[i], ...p.codo[i]);
    B.push(...p.codo[i], ...muneca);
    M.push(...marco(p.hombro[i], p.codo[i], p.mano[i], adelante, fuera), ...marco(p.codo[i], muneca, p.hombro[i], adelante, fuera));
  });
  [0, 1].forEach((i) => {
    const fuera = por(derecha, i === 0 ? 1 : -1);
    A.push(...p.cadera[i], ...p.rodilla[i]);
    B.push(...p.rodilla[i], ...p.tobillo[i]);
    M.push(
      ...marco(p.cadera[i], p.rodilla[i], p.tobillo[i], atras, fuera),
      // El gemelo, al lado contrario a la punta del pie.
      ...marco(p.rodilla[i], p.tobillo[i], resta(p.tobillo[i], p.pie[i]), atras, fuera),
    );
  });
  // Orden en el shader: brazoD, antebrazoD, brazoI, antebrazoI, musloD, tibiaD, musloI, tibiaI.
  return {
    torso: [...derecha, ...arriba, ...adelante],
    A, B, M,
    pies: [...unidad(p.pie[0]), ...unidad(p.pie[1])],
  };
}
