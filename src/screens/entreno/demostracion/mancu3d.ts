// Mancu en 3D: pasa las mismas posturas de las animaciones 2D (figura.ts) a un esqueleto en el
// espacio, en metros, más el material (barra, mancuernas, banco…) como piezas sencillas.
// Geometría pura (sin WebGL): la usa motor3d.ts para pintar y las pruebas para comprobarla.
//
// Ejes: x a la derecha de Mancu… vista desde delante, y arriba, z hacia delante. Suelo en y = 0.
// De lado, la x del dibujo pasa a ser la z (Mancu mira hacia +z) y la profundidad se inventa
// con anchos fijos (hombros, caderas, manos). De frente, la x del dibujo es la x y la profundidad
// sale del escorzo del muslo y de no atravesar el cuerpo con las manos.

import { L, SUELO, dir, fase, ik, mas, mezclaFrente, mezclaLado, type Forma, type Mango, type MusculoFigura, type P, type Variante } from './figura.ts';

export type V3 = [number, number, number];

/** Metros por unidad del dibujo 2D (el tronco de 46 unidades mide ~0,52 m). */
const K = 0.0112;
/** El tobillo apoyado (y = SUELO - 4 en 2D) queda a 6,6 cm del suelo, como en la malla. */
const Y0 = 0.021;
const X: V3 = [1, 0, 0];
const Y: V3 = [0, 1, 0];
const Z: V3 = [0, 0, 1];

/**
 * Longitudes en 3D: brazo, antebrazo (hasta el centro de la mano), muslo y tibia. Brazo y
 * antebrazo suman el alcance del dibujo (0,56 m) a partes iguales, como una persona (la malla de
 * Mancu, modelo/mancu.py, se estira a estas medidas); hombros, caderas y tobillos van donde los tiene la malla.
 */
export const LARGO = { brazo: 0.28, antebrazo: 0.28, muslo: L.muslo * K, tibia: L.tibia * K, tronco: L.tronco * K };
/** Del cuello (arriba del tronco) a los hombros y de la pelvis a las caderas. */
export const HOMBRO = { bajo: 0.095, ancho: 0.2 };
export const CADERA = { bajo: 0.018, ancho: 0.098 };
/**
 * Tangente de medio campo de visión de la cámara. Es un objetivo largo: con uno corto, lo que queda
 * cerca (un pie, una mano) sale más grande y Mancu parecería cambiar de proporciones de un ejercicio a otro.
 */
export const TAN_MEDIA = 1 / 6;
/** De la muñeca al centro de la mano. */
export const MANO = 0.065;
/** Dónde queda lo que se agarra con el puño cerrado, desde la muñeca: hacia los nudillos y hacia la palma. */
export const PUNO = { eje: 0.075, palma: 0.032 };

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
  /** Cuánto se cierra cada mano (0 abierta, 1 agarra); sin él, abiertas. */
  agarre?: [number, number];
  /**
   * Mano apoyada en el suelo: hacia dónde apuntan los dedos (la palma, plana hacia abajo; la
   * muñeca se dobla y el antebrazo gira). Sin él, la mano sigue al antebrazo.
   */
  plana?: [V3 | null, V3 | null];
  /** Hacia dónde mira la palma de esas manos (sin él, al suelo): una pared, el pecho, el palo… */
  palma?: [V3 | null, V3 | null];
  /** Dónde queda exactamente cada muñeca, si no se deduce de la mano. */
  muneca?: [V3, V3];
  /** Espalda redondeada (negativo) o arqueada (positivo): metros que se mueve su punto medio. */
  curva?: number;
}

/** Movimiento definido directamente en 3D, con todo el ciclo (no solo la ida y la vuelta). */
export interface Movimiento3D {
  /** Postura en el instante `u` del ciclo, en [0, 1); u = 1 es otra vez u = 0. */
  pose: (u: number) => Pose3D;
  /** Pared, poste o barra fija en la que se apoya. */
  fijo?: Equipo3D;
  /** Palo que lleva en las manos (medio largo, en metros). */
  palo?: number;
  /** Cámara: giro en grados (0 de frente) y altura en radianes. */
  giro: number;
  alto: number;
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

/**
 * El hombro acompaña al brazo, como la escápula: sube y se mete un poco al levantar el brazo por
 * encima de la horizontal, se adelanta al empujar o estirarse hacia delante y se echa atrás al
 * tirar con la mano por detrás del pecho.
 */
export function escapula(hombro: V3, mano: V3, arriba: V3, adelante: V3, derecha: V3, k: number): V3 {
  const d = resta(mano, hombro);
  const u = unidad(d);
  const alcance = Math.min(1, largo(d) / (LARGO.brazo + LARGO.antebrazo));
  const sube = Math.max(0, Math.min(1, (punto(u, arriba) + 0.2) / 1.2)) * alcance;
  const f = punto(u, adelante);
  const avance = f > 0 ? 0.03 * f * alcance : 0.03 * Math.max(-1, f * 2);
  return suma(hombro, suma(suma(por(arriba, 0.045 * sube), por(adelante, avance)), por(derecha, -k * 0.015 * sube)));
}

/** La mano (o el pie) cambia de sitio entre las dos posturas. */
const libre = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]) >= 0.5;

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
  if (o === 'mancuerna') return 0.325;
  if (o === 'disco' || o === 'barra') return 0.26;
  return 0.23;
}

/** Postura en el instante `u` de la repetición: la hecha a mano, si la hay, o la del dibujo a su ritmo. */
export const poseEn = (v: Variante, u: number): Pose3D => (v.en3D ? v.en3D.pose(u) : pose3D(v, fase(u, v)));

/** Esqueleto en 3D de la variante en la fase `s` (0 inicio, 1 final). */
export function pose3D(v: Variante, s: number): Pose3D {
  if (v.en3D) return v.en3D.pose(s / 2); // la mitad del ciclo es el final
  const agarre = agarreDe(v);
  const [ca, cb] = [v.a.curva ?? 0, v.b.curva ?? 0];
  const curva = ca + (cb - ca) * Math.min(1, Math.max(0, s));
  return agarrar(v, apoyarManos({ ...pose3DSinManos(v, s), agarre, ...(curva ? { curva } : {}) }, agarre, v.apoyo === undefined ? 0 : (186 - v.apoyo) * K + 0.03));
}

/**
 * Las manos abiertas que llegan al suelo (o al banco, a la altura `alto`) se apoyan planas: la palma abajo, los dedos hacia la
 * cabeza (boca abajo) o hacia los pies (boca arriba) y la muñeca
 * unos centímetros por encima del talón de la mano; el codo se recoloca para llegar a ella.
 */
/** Muñeca de una mano orientada: detrás de la palma y algo más adentro (en el suelo, más alta). */
export const munecaPlana = (centro: V3, dedos: V3, haciaPalma: V3 = [0, -1, 0]): V3 =>
  suma(suma(centro, por(haciaPalma, -0.015)), por(dedos, -0.05));

function apoyarManos(p: Pose3D, agarre: [number, number], alto = 0): Pose3D {
  const horizontal = (a: V3): V3 => [a[0], 0, a[2]];
  let cambia = false;
  const mano = [...p.mano] as [V3, V3];
  const codo = [...p.codo] as [V3, V3];
  const plana: [V3 | null, V3 | null] = [null, null];
  for (const i of [0, 1]) {
    if (agarre[i] > 0 || p.mano[i][1] > alto + 0.075) continue;
    // Tumbado boca abajo, los dedos hacia la cabeza; boca arriba (puente), hacia los pies; de pie
    // o sentado, hacia donde queda la mano.
    const tronco = horizontal(resta(p.cuello, p.pelvis));
    let u = largo(tronco) > 0.1 ? por(tronco, p.adelante[1] < 0 ? 1 : -1) : horizontal(resta(p.mano[i], p.hombro[i]));
    if (largo(u) < 0.03) u = horizontal(p.adelante);
    if (largo(u) < 1e-3) continue;
    u = unidad(u);
    const palma: V3 = [p.mano[i][0], alto + 0.015, p.mano[i][2]];
    const [c] = ik3(p.hombro[i], munecaPlana(palma, u), LARGO.brazo, LARGO.antebrazo - MANO, p.codo[i]);
    codo[i] = c;
    mano[i] = palma;
    plana[i] = u;
    cambia = true;
  }
  return cambia ? { ...p, codo, mano, plana } : p;
}

/** Agarre de cada ejercicio, si no dice otro: las barras en prono; mancuernas y asas, neutro. */
const mangoDe = (v: Variante): Mango =>
  v.mango ?? (v.travesano || ['disco', 'barra', 'rueda'].includes(v.objeto?.tipo ?? '') || (v.sinSuelo && !v.objeto) ? 'prono' : 'neutro');

/** Centro de la barra que se apoya en los trapecios o en la cadera. */
const barraApoyada = (en: 'hombro' | 'cadera', p: Pose3D, grueso: number): V3 => (en === 'cadera'
  ? suma(p.pelvis, por(p.adelante, grueso))
  : suma(suma(p.cuello, por(p.adelante, -0.065)), por(unidad(resta(p.cuello, p.pelvis)), -0.035)));

/** Almohadilla de encima de un hombro (hack, gemelos de pie); de ella sale el asa que agarra la mano. */
const almohadillaHombro = (p: Pose3D, i: number): V3 =>
  suma([p.hombro[i][0] * 0.72, p.hombro[i][1], p.hombro[i][2]], por(unidad(resta(p.cuello, p.pelvis)), 0.122));

/** Hacia dónde van los dedos (los nudillos) y la palma de una mano que agarra, según venga el antebrazo. */
function orientarPuno(mango: Mango, k: number, ante: V3, eje?: V3): [V3, V3] {
  const sin = (d: V3, e: V3) => unidad(resta(d, por(e, punto(d, e))));
  if (eje) {
    const dedos = sin(ante, eje);
    const palma = cruz(dedos, eje);
    return [dedos, palma[0] * k > 0 ? por(palma, -1) : palma];
  }
  if (mango === 'neutro') return [sin(ante, X), [-k, 0, 0]];
  const [e, s] = ({
    prono: [X, -1], supino: [X, 1], lateral: [Z, k], apertura: [Z, -k], vertical: [Y, k], cruce: [unidad([0, 0.5, 0.87]), k],
  } as Record<string, [V3, number]>)[mango];
  const dedos = sin(ante, e);
  return [dedos, por(cruz(dedos, e), s)];
}

/**
 * Las manos que agarran: el puño se cierra alrededor de la barra o del mango (que pasa por
 * `mano`), con la palma hacia donde toca en ese ejercicio, y la muñeca y el codo se recolocan.
 */
function agarrar(v: Variante, p: Pose3D): Pose3D {
  const agarre = p.agarre ?? [0, 0];
  if (agarre[0] < 1 && agarre[1] < 1) return p;
  const mango = mangoDe(v);
  const en = v.objeto?.en ?? 'manos';
  const conBarra = v.objeto?.tipo === 'disco' || v.objeto?.tipo === 'barra';
  const arriba = unidad(resta(p.cuello, p.pelvis));
  const [codo, mano, muneca] = [[...p.codo], [...p.mano], [p.mano[0], p.mano[1]]] as [V3, V3][];
  const plana = [p.plana?.[0] ?? null, p.plana?.[1] ?? null] as [V3 | null, V3 | null];
  const palma: [V3 | null, V3 | null] = [null, null];
  [1, -1].forEach((k, i) => {
    if (agarre[i] < 1) {
      muneca[i] = plana[i] ? munecaPlana(p.mano[i], plana[i]!) : suma(p.codo[i], por(unidad(resta(p.mano[i], p.codo[i])), LARGO.antebrazo - MANO));
      return;
    }
    const h = p.hombro[i];
    let meta = p.mano[i];
    let eje: V3 | undefined;
    // Hacia dónde se dobla el codo: donde ya lo hacía.
    const recta = unidad(resta(p.mano[i], h));
    let dobla = resta(resta(p.codo[i], h), por(recta, punto(resta(p.codo[i], h), recta)));
    // Pájaros: el codo va siempre hacia fuera y hacia el techo, sin irse atrás a mitad.
    if (mango === 'lateral' && v.vista === 'lado' && v.a.ancho !== v.b.ancho) dobla = [k * 0.6, 0.8, 0];
    let polo = suma(suma(h, por(resta(p.mano[i], h), 0.5)), por(unidad(dobla), 0.6));
    if (conBarra && en !== 'manos') {
      const c = barraApoyada(en as 'hombro' | 'cadera', p, 0.16);
      meta = [k * (en === 'hombro' ? 0.38 : 0.34), c[1], c[2]];
      // Con la barra a la espalda, los codos van abajo y algo atrás.
      if (en === 'hombro') polo = suma(h, suma(suma(por(arriba, -0.5), por(p.adelante, -0.25)), [k * 0.12, 0, 0]));
    }
    if (v.objeto?.tipo === 'almohadilla' && en === 'hombro') {
      const d = resta(meta, almohadillaHombro(p, i));
      eje = unidad([0, d[1], d[2]]);
    }
    let [c, m] = [p.codo[i], p.mano[i]];
    let [dedos, haciaPalma] = orientarPuno(mango, k, unidad(resta(m, c)), eje);
    for (let n = 0; n < 6; n++) {
      const destino = resta(resta(meta, por(dedos, PUNO.eje)), por(haciaPalma, PUNO.palma));
      [c, m] = ik3(h, destino, LARGO.brazo, LARGO.antebrazo - MANO, polo);
      [dedos, haciaPalma] = orientarPuno(mango, k, unidad(resta(m, c)), eje);
    }
    codo[i] = c;
    muneca[i] = m;
    mano[i] = suma(suma(m, por(dedos, PUNO.eje)), por(haciaPalma, PUNO.palma));
    plana[i] = dedos;
    palma[i] = haciaPalma;
  });
  return { ...p, codo, mano, muneca, plana, palma };
}

/** La mano relajada se cierra un poco, como la de una persona. */
const RELAJADA = 0.3;

/**
 * Cuánto cierra cada mano [derecha, izquierda]: agarra las pesas, las barras, las poleas y los
 * aparatos; apoyada en el suelo (flexiones, planchas) queda abierta; si no, relajada.
 */
export function agarreDe(v: Variante): [number, number] {
  if (v.agarra) return v.agarra;
  const o = v.objeto;
  // La barra a la espalda (sentadilla) o en la cadera (puente) también se sujeta con las manos.
  const enManos = o && o.tipo !== 'almohadilla' && o.tipo !== 'plataforma' && ['manos', 'hombro', 'cadera'].includes(o.en ?? 'manos');
  const conPeso = enManos || (v.cable && v.cableA !== 'pies');
  const manos = v.vista === 'lado' ? [v.a.mano, v.a.mano, v.b.mano, v.b.mano]
    : [v.a.mano, v.a.manoI ?? v.a.mano, v.b.mano, v.b.manoI ?? v.b.mano];
  const lado = (i: number) => {
    if (conPeso) return 1;
    const [a, b] = [manos[i], manos[i + 2]];
    if (Math.max(a[1], b[1]) > SUELO - 8) return 0;
    if (v.aparato && !v.sinSuelo && largo(resta([a[0], a[1], 0], [b[0], b[1], 0])) < 1) return 1;
    if (v.sinSuelo) return 1;
    return RELAJADA;
  };
  return [lado(0), lado(1)];
}

function pose3DSinManos(v: Variante, s: number): Pose3D {
  // Si las manos cambian de ancho (de lado) o de fondo (de frente), el dibujo 2D no ve todo el
  // recorrido: cada mano gira alrededor de su hombro, en 3D, de la postura inicial a la final
  // (aperturas, pájaros, cruzar los brazos…), en vez de cortar en línea recta.
  const cambia = v.vista === 'lado'
    ? (v.a.ancho ?? -1) !== (v.b.ancho ?? -1)
    : (v.a.fondo ?? -1) !== (v.b.fondo ?? -1);
  if (!cambia || s <= 0 || s >= 1) return esqueleto(v, s);
  const [A, B, C] = [esqueleto(v, 0), esqueleto(v, 1), esqueleto(v, s)];
  const local = (q: Esqueleto, i: number): V3 => {
    const d = resta(q.objetivos[i], q.hombro[i]);
    return [punto(d, q.marco[0]), punto(d, q.marco[1]), punto(d, q.marco[2])];
  };
  const objetivos = [0, 1].map((i) => {
    if (!C.libres[i]) return C.objetivos[i];
    const [va, vb] = [local(A, i), local(B, i)];
    const [la, lb] = [largo(va), largo(vb)];
    const [ua, ub] = [unidad(va), unidad(vb)];
    const ang = Math.acos(Math.max(-1, Math.min(1, punto(ua, ub))));
    const w = ang < 1e-3 ? [1 - s, s] : [Math.sin((1 - s) * ang) / Math.sin(ang), Math.sin(s * ang) / Math.sin(ang)];
    const u = suma(por(ua, w[0]), por(ub, w[1]));
    const l = la + (lb - la) * s;
    const [x, y, z] = por(u, l);
    return suma(C.hombro[i], suma(suma(por(C.marco[0], x), por(C.marco[1], y)), por(C.marco[2], z)));
  }) as [V3, V3];
  return esqueleto(v, s, objetivos);
}

interface Esqueleto extends Pose3D {
  /** Adonde va cada mano (antes de la cinemática inversa). */
  objetivos: [V3, V3];
  /** Manos que se mueven (las otras están agarradas a algo fijo). */
  libres: [boolean, boolean];
  /** Marco del tronco: derecha, arriba, adelante. */
  marco: [V3, V3, V3];
}

function esqueleto(v: Variante, s: number, objetivos?: [V3, V3]): Esqueleto {
  if (v.vista === 'lado') {
    const p = mezclaLado(v.a, v.b, s, v);
    const hombro2 = mas(p.c, dir(p.t), L.tronco);
    // Las caderas del dibujo son las articulaciones (la pelvis queda un poco más arriba): así la
    // pierna mide lo mismo que en el dibujo y la rodilla estirada no se dobla.
    const cuello = deLado(hombro2, 0);
    const arriba = unidad(resta(cuello, deLado(p.c, 0)));
    const pelvis = suma(deLado(p.c, 0), por(arriba, CADERA.bajo));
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
    const ancho = (v.a.ancho ?? anchoManos(v)) * (1 - s) + (v.b.ancho ?? anchoManos(v)) * s;
    const codos: V3[] = [];
    const manos: V3[] = [];
    const rodillas: V3[] = [];
    const tobillos: V3[] = [];
    // Manos libres (las que se mueven): el dibujo las pone respecto a su hombro, que está arriba
    // del tronco; el hombro de verdad está HOMBRO.bajo más abajo y la mano baja con él. Las que no
    // se mueven están agarradas a algo fijo (barra, suelo) y se quedan donde están.
    const libres: [boolean, boolean] = [
      libre(v.a.manoL ?? v.a.mano, v.b.manoL ?? v.b.mano) || v.a.ancho !== v.b.ancho,
      libre(v.a.mano, v.b.mano) || v.a.ancho !== v.b.ancho,
    ];
    const metas: V3[] = [];
    [1, -1].forEach((k, i) => {
      const am = i === 0 ? v.a.anchoL ?? ancho : ancho;
      let mano = deLado(manos2[i], k * am);
      if (libres[i]) mano = resta(mano, por(arriba, HOMBRO.bajo));
      if (objetivos) mano = objetivos[i];
      metas.push(mano);
      const [c2] = ik(hombro2, manos2[i], L.brazo, L.antebrazo, codo);
      const polo = deLado(c2, k * (v.abre ?? Math.max(HOMBRO.ancho, am) + 0.08));
      hombros[i] = escapula(hombros[i], mano, arriba, adelante, derecha, k);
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
      objetivos: metas as [V3, V3], libres, marco: [derecha, arriba, adelante],
    };
  }

  const p = mezclaFrente(v.a, v.b, s, v);
  const cuello = suma(deFrente(p.c, 0), [0, LARGO.tronco, 0]);
  const pelvis = suma(deFrente(p.c, 0), [0, CADERA.bajo, 0]);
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
  const metas: V3[] = [];
  const fondo = v.a.fondo !== undefined || v.b.fondo !== undefined
    ? (v.a.fondo ?? 0.04) * (1 - s) + (v.b.fondo ?? 0.04) * s
    : undefined;
  const libres: [boolean, boolean] = [
    libre(v.a.mano, v.b.mano) || v.a.fondo !== v.b.fondo,
    libre(v.a.manoI ?? v.a.mano, v.b.manoI ?? v.b.mano) || v.a.fondo !== v.b.fondo,
  ];
  ([[p.mano, 1], [p.manoI, -1]] as [P, number][]).forEach(([mano2, k], i) => {
    // Delante del cuerpo si el dibujo la pone encima del tronco o de los muslos. Las libres, respecto
    // al hombro de verdad (más bajo y más ancho que el del dibujo), como de lado.
    let mano = deFrente(mano2, fondo ?? 0.04);
    if (libres[i]) mano = suma(mano, [k * (HOMBRO.ancho - L.hombros * K), -HOMBRO.bajo, 0]);
    if (objetivos) mano = objetivos[i];
    for (let n = 0; n < 30 && dentroCuerpo(mano, pelvis, cuello, caderas, rodillas) < 0.07; n++) mano = suma(mano, [0, 0, 0.02]);
    metas.push(mano);
    const hombroDibujo: P = [hombro2[0] + k * L.hombros, hombro2[1]];
    // Si la mano se ve más cerca del hombro que el largo del brazo, el antebrazo va hacia delante:
    // el codo queda donde se ve la mano (plancha lateral sobre el antebrazo, press con los codos fuera).
    // Con el brazo casi recto el dibujo no dice hacia qué lado se dobla: se mira como si estuviera algo doblado.
    const d: P = [mano2[0] - hombroDibujo[0], mano2[1] - hombroDibujo[1]];
    const corto = Math.min(1, (0.88 * (L.brazo + L.antebrazo)) / (Math.hypot(...d) || 1));
    const [c2] = ik(hombroDibujo, mas(hombroDibujo, d, corto), L.brazo, L.antebrazo, (k * codo) as 1 | -1);
    // De un caso al otro se pasa poco a poco, para que el codo no salte a mitad del recorrido.
    const rampa = (x: number) => { const y = Math.min(1, Math.max(0, x)); return y * y * (3 - 2 * y); };
    const alFrente = rampa((mano[2] - 0.15) / 0.1) * rampa((L.brazo * 1.5 - Math.hypot(...d)) / (L.brazo * 0.4));
    const polo = v.codosFuera
      ? suma(hombros[i], [k, -0.5, -0.35])
      : suma(por(deFrente(c2, mano[2] * 0.5 - 0.05), 1 - alFrente), por(deFrente(mano2, -0.1), alFrente));
    hombros[i] = escapula(hombros[i], mano, [0, 1, 0], [0, 0, 1], [1, 0, 0], k);
    const [c3, m3] = ik3(hombros[i], mano, LARGO.brazo, LARGO.antebrazo, polo);
    codos.push(c3); manos.push(m3);
  });
  const q: Esqueleto = {
    pelvis, cuello, adelante: [0, 0, 1], cabezaArriba: [0, 1, 0], cabezaAdelante: [0, 0, 1],
    hombro: hombros, codo: codos as [V3, V3], mano: manos as [V3, V3],
    cadera: caderas, rodilla: rodillas as [V3, V3], tobillo: tobillos as [V3, V3],
    pie: [unidad([0.2, 0, 1]), unidad([-0.2, 0, 1])],
    objetivos: metas as [V3, V3], libres, marco: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  };
  return v.deCostado ? tumbarDeCostado(q) : q;
}

/**
 * Plancha lateral: gira todo el cuerpo (de frente) alrededor del codo derecho de la imagen hasta
 * que los pies tocan el suelo, apoyado en ese antebrazo.
 */
function tumbarDeCostado(q: Esqueleto): Esqueleto {
  const eje = q.codo[0];
  const giro = (a: number) => {
    const [c, sn] = [Math.cos(a), Math.sin(a)];
    const vec = (d: V3): V3 => [d[0] * c - d[1] * sn, d[0] * sn + d[1] * c, d[2]];
    const pt = (p: V3): V3 => suma(eje, vec(resta(p, eje)));
    return { vec, pt };
  };
  // Ángulo (hacia la derecha de la imagen) con el que el tobillo más bajo queda a ras de suelo.
  const altoPies = (a: number) => {
    const { pt } = giro(a);
    return Math.min(pt(q.tobillo[0])[1], pt(q.tobillo[1])[1]) - eje[1];
  };
  let [lo, hi] = [-Math.PI / 2, 0];
  for (let n = 0; n < 40; n++) {
    const m = (lo + hi) / 2;
    if (altoPies(m) > 0.0) lo = m; else hi = m;
  }
  const { vec, pt } = giro((lo + hi) / 2);
  // El codo apoyado queda a 5 cm del suelo.
  const subir: V3 = [0, 0.05 - eje[1], 0];
  const P = (p: V3) => suma(pt(p), subir);
  const P2 = (a: [V3, V3]) => a.map(P) as [V3, V3];
  return {
    ...q,
    pelvis: P(q.pelvis), cuello: P(q.cuello),
    adelante: vec(q.adelante), cabezaArriba: vec(q.cabezaArriba), cabezaAdelante: vec(q.cabezaAdelante),
    hombro: P2(q.hombro), codo: P2(q.codo), mano: P2(q.mano), cadera: P2(q.cadera),
    rodilla: P2(q.rodilla), tobillo: P2(q.tobillo), pie: q.pie.map(vec) as [V3, V3],
    objetivos: P2(q.objetivos), marco: q.marco.map(vec) as [V3, V3, V3],
  };
}

// ---- Material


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
  const sube = (p: P, fondo: number) => (vista === 'lado' ? deLado(p, fondo) : deFrente(p, fondo));
  const fondoEje: V3 = vista === 'lado' ? X : Z;
  if (f.t === 'linea' && f.z !== undefined) {
    // Barras a un costado (paralelas de fondos), o a los dos.
    for (const z of f.doble ? [f.z, -f.z] : [f.z]) {
      eq.capsulas.push({ a: sube(f.a, z), b: sube(f.b, z), r: Math.max(0.014, (f.w * K) / 2) });
    }
    return;
  }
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
    eq.cajas.push({ c: medio(a, b), u: unidad(resta(b, a)), e: fondoEje, h: [largo(resta(b, a)) / 2 + 0.02, (f.w * K) / 2, f.fondo ?? 0.17] });
    return;
  }
  if (f.t === 'rect') {
    const c: P = [f.x + f.w / 2, f.y + f.h / 2];
    if (vista === 'lado') eq.cajas.push({ c: deLado(c, 0), u: Z, e: X, h: [(f.w * K) / 2, (f.h * K) / 2, f.fondo ?? 0.17] });
    // De frente, el asiento acaba antes de las corvas.
    else eq.cajas.push({ c: deFrente(c, -0.01), u: X, e: Z, h: [(f.w * K) / 2, (f.h * K) / 2, 0.17] });
  }
}

/** Material de la variante en la fase `s`, colocado según la postura en 3D. */
export function equipo3D(v: Variante, s: number, pose: Pose3D = pose3D(v, s)): Equipo3D {
  const eq: Equipo3D = { capsulas: [], cajas: [], discos: [] };
  if (v.en3D) {
    const { fijo, palo } = v.en3D;
    if (palo) {
      const c = medio(pose.mano[0], pose.mano[1]);
      const eje = unidad(resta(pose.mano[0], pose.mano[1]));
      eq.capsulas.push({ a: suma(c, por(eje, -palo)), b: suma(c, por(eje, palo)), r: 0.014 });
    }
    eq.capsulas.push(...(fijo?.capsulas ?? []));
    eq.cajas.push(...(fijo?.cajas ?? []));
    eq.discos.push(...(fijo?.discos ?? []));
    return eq;
  }
  for (const f of v.aparato ?? []) aparato(eq, f, v.vista);
  const manos = medio(pose.mano[0], pose.mano[1]);
  /** El mango que sujeta cada mano: cruza el puño, de lado a lado de la palma. */
  const mangos = [0, 1].map((i) => (pose.plana?.[i] && pose.palma?.[i] ? unidad(cruz(pose.plana[i]!, pose.palma[i]!)) : X));
  const agarran = [0, 1].filter((i) => (pose.agarre?.[i] ?? 0) >= 1);
  const asa = (i: number) => eq.capsulas.push({ a: suma(pose.mano[i], por(mangos[i], -0.065)), b: suma(pose.mano[i], por(mangos[i], 0.065)), r: 0.015 });
  const enBarra = mangoDe(v) === 'prono' || mangoDe(v) === 'supino';
  if (v.travesano) eq.capsulas.push({ a: suma(manos, [-v.travesano, 0, 0]), b: suma(manos, [v.travesano, 0, 0]), r: 0.017 });
  if (v.asas) {
    for (const i of agarran) {
      asa(i);
      eq.capsulas.push({ a: pose.mano[i], b: [Math.sign(pose.mano[i][0]) * 0.13, pose.mano[i][1], pose.mano[i][2]], r: 0.012 });
    }
  }
  if (v.cable) {
    const ancla = v.vista === 'lado' ? deLado(v.cable, 0) : deFrente(v.cable, 0);
    const cable = (a: V3, b: V3) => {
      eq.capsulas.push({ a, b, r: 0.006 });
      eq.discos.push({ c: a, e: v.vista === 'lado' ? X : Z, r: 0.045, h: 0.018 });
    };
    if (v.cableA === 'pies') cable(ancla, v.vista === 'lado' ? pose.tobillo[1] : pose.tobillo[0]);
    else if (v.cableDoble) {
      cable(ancla, pose.mano[0]);
      cable([-ancla[0], ancla[1], ancla[2]], pose.mano[1]);
    } else if (agarran.length < 2) cable(ancla, pose.mano[agarran[0] ?? 0]);
    else if (enBarra) cable(ancla, manos);
    else {
      // Cuerda o agarre en V: cada mano tira de su cabo y los dos se juntan en el cable.
      const nudo = suma(manos, por(unidad(resta(ancla, manos)), 0.13));
      cable(ancla, nudo);
      for (const m of pose.mano) eq.capsulas.push({ a: m, b: nudo, r: 0.007 });
    }
  }
  const o = v.objeto;
  if (!o) return eq;
  const d: V3 = o.d ? (v.vista === 'lado' ? [0, -o.d[1] * K, o.d[0] * K] : [o.d[0] * K, -o.d[1] * K, 0]) : [0, 0, 0];
  const en = o.en ?? 'manos';
  const base = en === 'cadera' || en === 'hombro' ? barraApoyada(en, pose, o.tipo === 'almohadilla' ? 0.22 : 0.16)
      : en === 'pies' ? (v.vista === 'lado' ? [0, pose.tobillo[1][1], pose.tobillo[1][2]] as V3 : medio(pose.tobillo[0], pose.tobillo[1]))
        : manos;
  // A la espalda, la barra va sobre los trapecios (el desplazamiento del dibujo 2D ya está en la base).
  const c = en === 'hombro' ? base : suma(base, d);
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
    case 'mancuerna':
      // Con las dos manos (sumo), una sola pesa que cuelga vertical: se coge por el disco de arriba.
      if (v.vista === 'frente' && largo(resta(pose.mano[0], pose.mano[1])) < 0.2) mancuerna(eq, suma(manos, [0, -0.095, 0]), Y);
      else for (const i of agarran) mancuerna(eq, pose.mano[i], mangos[i]);
      break;
    case 'agarre':
      // De polea y en barra, una sola barra corta para las dos manos; si no, un asa en cada una.
      if (v.cable && enBarra && agarran.length === 2) eq.capsulas.push({ a: suma(pose.mano[0], [0.07, 0, 0]), b: suma(pose.mano[1], [-0.07, 0, 0]), r: 0.015 });
      else agarran.forEach(asa);
      break;
    case 'rueda':
      eq.discos.push({ c: c, e: X, r: 0.1, h: 0.035 });
      eq.capsulas.push({ a: suma(c, [-0.2, 0, 0]), b: suma(c, [0.2, 0, 0]), r: 0.014 });
      break;
    case 'plataforma': {
      // Plataforma de la prensa: una placa bajo los pies, perpendicular a la pierna.
      const pierna = unidad(resta(pose.tobillo[1], pose.cadera[1]));
      // Apoya en la planta o, si el pie está en punta, en los dedos: nunca lo atraviesa.
      const punta = punto(pose.pie[1], pierna);
      const planta = Math.max(0.066, 0.15 * punta + 0.055 * Math.sqrt(Math.max(0, 1 - punta * punta)));
      const centro = suma([0, c[1], c[2]], por(pierna, planta + 0.022));
      eq.cajas.push({ c: centro, u: unidad(cruz(pierna, X)), e: X, h: [0.24, 0.02, 0.26] });
      break;
    }
    case 'almohadilla':
      if (v.vista === 'frente') {
        // Por fuera del brazo, que es lo que las empuja.
        [1, -1].forEach((k, i) => {
          const b = unidad(resta(pose.codo[i], pose.hombro[i]));
          const fuera = unidad([-k * b[1], k * b[0], 0]);
          eq.discos.push({ c: suma(suma(pose.codo[i], por(b, -0.04)), por(fuera, 0.095)), e: Z, r: 0.05, h: 0.09 });
        });
      } else if (en === 'hombro') {
        // Dos almohadillas, una encima de cada hombro.
        pose.hombro.forEach((_, i) => {
          const q = almohadillaHombro(pose, i);
          eq.discos.push({ c: q, e: X, r: 0.045, h: 0.055 });
          // Y el asa que sale hacia delante, donde agarran las manos.
          const m = pose.mano[i];
          eq.capsulas.push({ a: q, b: suma(m, por(unidad(resta(m, q)), 0.05)), r: 0.012 });
        });
      } else if (en === 'pies') {
        // El rodillo apoya en la espinilla o detrás del tobillo: tangente a la pierna, no dentro de ella.
        const [r, t] = [pose.rodilla[1], pose.tobillo[1]];
        const tibia = unidad(resta([0, t[1], t[2]], [0, r[1], r[2]]));
        const delante = unidad(resta(pose.pie[1], por(tibia, punto(pose.pie[1], tibia))));
        const q = suma(suma([0, t[1], t[2]], por(tibia, -0.07)), por(delante, o.detras ? -0.1 : 0.088));
        eq.discos.push({ c: q, e: X, r: 0.05, h: 0.2 });
      } else {
        eq.discos.push({ c: [0, c[1], c[2]], e: X, r: 0.07, h: 0.17 });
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
  if (v.en3D) return encuadreAjustado(v, v.en3D, aspecto);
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
  const tanV = TAN_MEDIA;
  const tanH = tanV * Math.min(1, aspecto);
  const distancia = 1.04 * Math.max(radioSuelo / tanH + radioSuelo * 0.6, mitadAlto / tanV + radioSuelo * 0.6, 0.375 / tanV);
  const detras = activos.some((m) => DETRAS.includes(m)) && !activos.includes('pecho');
  const giro = v.vista === 'lado' ? (detras ? -125 : -58) : (detras ? 195 : 16);
  return { objetivo, distancia, giro, alto: tumbado ? 0.42 : 0.1 };
}

/**
 * Encuadre de los movimientos hechos a mano: lo más cerca que se puede sin que Mancu se salga en
 * ningún momento del ciclo, visto desde su cámara (en las listas la animación es pequeña).
 */
function encuadreAjustado(v: Variante, m: Movimiento3D, aspecto: number): Encuadre {
  const bolas: [V3, number][] = [];
  for (let i = 0; i < 16; i++) {
    const p = m.pose(i / 16);
    bolas.push([p.pelvis, 0.16], [suma(p.cuello, por(unidad(p.cabezaArriba), 0.17)), 0.13]);
    for (const k of [0, 1]) {
      bolas.push([p.hombro[k], 0.08], [p.codo[k], 0.05], [p.mano[k], 0.1], [p.rodilla[k], 0.07],
        [p.tobillo[k], 0.07], [suma(p.tobillo[k], por(p.pie[k], 0.15)), 0.04]);
    }
    if (m.palo) for (const c of equipo3D(v, 0, p).capsulas) bolas.push([c.a, c.r], [c.b, c.r]);
  }
  const a = (m.giro * Math.PI) / 180;
  const haciaCamara: V3 = [Math.sin(a) * Math.cos(m.alto), Math.sin(m.alto), Math.cos(a) * Math.cos(m.alto)];
  const der = unidad(cruz(Y, haciaCamara));
  const arr = cruz(haciaCamara, der);
  const tanV = TAN_MEDIA;
  const tanH = tanV * Math.min(1, aspecto);
  let objetivo = m.pose(0).pelvis;
  let distancia = 3;
  for (let n = 0; n < 12; n++) {
    // Bordes de la imagen (en fracción del campo) y corrección del centro y la distancia.
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [q, r] of bolas) {
      const d = resta(q, objetivo);
      const z = distancia - punto(d, haciaCamara);
      const [x, y] = [punto(d, der), punto(d, arr)];
      x0 = Math.min(x0, (x - r) / (z * tanH)); x1 = Math.max(x1, (x + r) / (z * tanH));
      y0 = Math.min(y0, (y - r) / (z * tanV)); y1 = Math.max(y1, (y + r) / (z * tanV));
    }
    objetivo = suma(objetivo, suma(por(der, ((x0 + x1) / 2) * distancia * tanH), por(arr, ((y0 + y1) / 2) * distancia * tanV)));
    distancia *= (Math.max(x1 - x0, y1 - y0) / 2) * 1.06;
  }
  return { objetivo, distancia, giro: m.giro, alto: m.alto };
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
 * `defecto` si el hueso está recto) y el lado, el que dice `mano` (sentido fijo de los ejes) o, si
 * no se da, el que queda hacia fuera del cuerpo (`fuera`).
 */
export function marco(a: V3, b: V3, hacia: V3, defecto: V3, fuera: V3, mano?: 1 | -1): number[] {
  const u = unidad(resta(b, a));
  let v = resta(hacia, a);
  v = resta(v, por(u, punto(v, u)));
  // La cinemática deja siempre el codo una pizca doblado hacia donde se va a doblar: en los brazos
  // vale esa dirección hasta casi recto, y así el brazo no gira de golpe sobre sí mismo.
  if (largo(v) < (mano ? 0.002 : 0.02)) v = resta(defecto, por(u, punto(defecto, u)));
  if (largo(v) < 1e-4) v = Math.abs(u[1]) < 0.9 ? resta(Y, por(u, u[1])) : resta(Z, por(u, u[2]));
  v = unidad(v);
  let w = cruz(u, v);
  if (mano ? mano < 0 : punto(w, fuera) < 0) w = por(w, -1);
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
    // Un brazo siempre se dobla hacia el mismo lado de su cuerpo: su marco nunca pasa a ser el del
    // otro brazo (en espejo), ni al cruzarlo por delante ni al subirlo.
    const brazo = i === 0 ? -1 : 1;
    // Muñeca: la mano queda MANO más allá.
    const ante = resta(p.mano[i], p.codo[i]);
    const plana = p.plana?.[i];
    const muneca = p.muneca ? p.muneca[i] : plana ? munecaPlana(p.mano[i], plana, p.palma?.[i] ?? undefined) : suma(p.codo[i], por(unidad(ante), Math.max(0.05, largo(ante) - MANO)));
    A.push(...p.hombro[i], ...p.codo[i]);
    B.push(...p.codo[i], ...muneca);
    M.push(...marco(p.hombro[i], p.codo[i], p.muneca?.[i] ?? p.mano[i], adelante, fuera, brazo), ...marco(p.codo[i], muneca, p.hombro[i], adelante, fuera, brazo));
  });
  [0, 1].forEach((i) => {
    const fuera = por(derecha, i === 0 ? 1 : -1);
    // Como los brazos, cada pierna tiene siempre los ejes de su lado (nunca los de la otra, en espejo).
    const pierna = i === 0 ? 1 : -1;
    A.push(...p.cadera[i], ...p.rodilla[i]);
    B.push(...p.rodilla[i], ...p.tobillo[i]);
    const muslo = marco(p.cadera[i], p.rodilla[i], p.tobillo[i], atras, fuera, pierna);
    // El gemelo, al lado contrario a la punta del pie. Con el pie en punta (en línea con la tibia) eso
    // no dice nada, y poco a poco manda la rodilla: el gemelo queda por donde se dobla.
    const eje = unidad(resta(p.tobillo[i], p.rodilla[i]));
    const corva = unidad(por(cruz(muslo.slice(0, 3) as V3, eje), pierna));
    const talon = resta(por(p.pie[i], -1), por(eje, -punto(p.pie[i], eje)));
    const x = Math.min(1, Math.max(0, (punto(talon, corva) - 0.1) / 0.4));
    const f = x * x * (3 - 2 * x);
    const gemelo = suma(por(unidad(largo(talon) > 1e-4 ? talon : corva), f), por(corva, 1 - f));
    M.push(...muslo, ...marco(p.rodilla[i], p.tobillo[i], suma(p.rodilla[i], gemelo), atras, fuera, pierna));
  });
  // Orden en el shader: brazoD, antebrazoD, brazoI, antebrazoI, musloD, tibiaD, musloI, tibiaI.
  return {
    torso: [...derecha, ...arriba, ...adelante],
    A, B, M,
    pies: [...unidad(p.pie[0]), ...unidad(p.pie[1])],
  };
}
