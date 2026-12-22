// Movimientos del calentamiento, hechos directamente en 3D y por articulaciones: dónde está la
// cadera, cuánto se inclina el tronco y qué ángulo hace cada segmento en cada instante del ciclo.
// A diferencia de los ejercicios (dos posturas dibujadas y su mezcla), aquí manda el tiempo: unas
// partes van un poco por detrás de otras, los lados se alternan y el cuerpo compensa el peso.
//
// Ejes como en mancu3d.ts: x hacia el lado 0, y arriba, z hacia delante. Metros y grados.
import {
  CADERA, HOMBRO, LARGO, MANO, PUNO, cruz, escapula, ik3, por, punto, resta, suma, unidad,
  type Movimiento3D, type Pose3D, type V3,
} from './mancu3d.ts';

const R = Math.PI / 180;
const sen = (g: number) => Math.sin(g * R);
const cos = (g: number) => Math.cos(g * R);
const mezcla = (a: number, b: number, s: number) => a + (b - a) * s;
const frac = (u: number) => u - Math.floor(u);
/** Sale y llega parado, sin tirones (también en la aceleración). */
const suave = (x: number) => { const y = Math.min(1, Math.max(0, x)); return y * y * y * (y * (y * 6 - 15) + 10); };
/** Vaivén de péndulo: 0 → 1 → 0 en un ciclo, `retraso` más tarde. */
const vaiven = (u: number, retraso = 0) => 0.5 - 0.5 * Math.cos(2 * Math.PI * (u - retraso));
/** Ida entre `a` y `b` del ciclo, pausa y vuelta entre `c` y `d` (0 → 1 → 0). */
const repeticion = (u: number, a: number, b: number, c: number, d: number, retraso = 0) => {
  const x = frac(u - retraso);
  return suave((x - a) / (b - a)) - suave((x - c) / (d - c));
};

/** Altura del tobillo con el pie plano, y de la cadera con las piernas casi rectas. */
const TOBILLO = 0.066;
const DE_PIE = TOBILLO + LARGO.muslo + LARGO.tibia - 0.004;
const LADOS = [1, -1] as const;

/** Tronco rígido: `c` es el centro de las caderas; inclina hacia delante (−90, boca arriba) y ladea. */
function tronco(c: V3, inclina: number, ladea = 0) {
  const lado = (v: V3): V3 => [v[0] * cos(ladea) + v[1] * sen(ladea), v[1] * cos(ladea) - v[0] * sen(ladea), v[2]];
  const arriba = lado([0, cos(inclina), sen(inclina)]);
  const adelante = lado([0, -sen(inclina), cos(inclina)]);
  const derecha = cruz(arriba, adelante);
  const cuello = suma(c, por(arriba, LARGO.tronco));
  return {
    arriba, adelante, derecha, cuello,
    pelvis: suma(c, por(arriba, CADERA.bajo)),
    hombro: LADOS.map((k) => suma(suma(cuello, por(arriba, -HOMBRO.bajo)), por(derecha, k * HOMBRO.ancho))) as [V3, V3],
    cadera: LADOS.map((k) => suma(c, por(derecha, k * CADERA.ancho))) as [V3, V3],
  };
}
type Tronco = ReturnType<typeof tronco>;

interface Brazo { hombro: V3; codo: V3; muneca: V3; mano: V3; dedos: V3 | null; palma: V3 | null; agarre: number }
interface Pierna { rodilla: V3; tobillo: V3; pie: V3 }

/** Quita a `v` lo que tiene en la dirección `u`: queda perpendicular. */
const perpendicular = (v: V3, u: V3): V3 => unidad(resta(v, por(u, punto(v, u))));

/** Del punto de apoyo de la palma (o del centro del puño, si agarra) a la muñeca. */
const desdeMuneca = (dedos: V3, palma: V3, agarre: number): V3 =>
  agarre >= 1 ? suma(por(dedos, PUNO.eje), por(palma, PUNO.palma)) : suma(por(dedos, 0.05), por(palma, 0.015));

/** Brazo que gira por hombro y codo: direcciones del brazo y del antebrazo y hacia dónde mira la palma. */
function brazoLibre(t: Tronco, i: 0 | 1, brazo: V3, ante: V3, palma: V3, agarre = 0.3): Brazo {
  const [b, a] = [unidad(brazo), unidad(ante)];
  const p = perpendicular(palma, a);
  const h = escapula(t.hombro[i], suma(suma(t.hombro[i], por(b, LARGO.brazo)), por(a, LARGO.antebrazo)), t.arriba, t.adelante, t.derecha, LADOS[i]);
  const codo = suma(h, por(b, LARGO.brazo));
  const muneca = suma(codo, por(a, LARGO.antebrazo - MANO));
  return { hombro: h, codo, muneca, mano: suma(muneca, desdeMuneca(a, p, agarre)), dedos: a, palma: p, agarre };
}

/** Brazo que llega con la mano a un sitio, el codo hacia `polo` (dirección). */
function brazoA(t: Tronco, i: 0 | 1, mano: V3, dedos: V3, palma: V3, polo: V3, agarre = 0): Brazo {
  const d = unidad(dedos);
  const p = perpendicular(palma, d);
  const h = escapula(t.hombro[i], mano, t.arriba, t.adelante, t.derecha, LADOS[i]);
  const [codo, muneca] = ik3(h, resta(mano, desdeMuneca(d, p, agarre)), LARGO.brazo, LARGO.antebrazo - MANO, suma(h, polo));
  return { hombro: h, codo, muneca, mano: suma(muneca, desdeMuneca(d, p, agarre)), dedos: d, palma: p, agarre };
}

/** Pierna apoyada: el pie donde se diga y la rodilla hacia `polo` (dirección). */
function piernaA(cadera: V3, tobillo: V3, pie: V3, polo: V3): Pierna {
  const [rodilla, fin] = ik3(cadera, tobillo, LARGO.muslo, LARGO.tibia, suma(cadera, polo));
  return { rodilla, tobillo: fin, pie: unidad(pie) };
}

/** Pierna que gira por cadera y rodilla. */
function piernaLibre(cadera: V3, muslo: V3, tibia: V3, pie: V3): Pierna {
  const rodilla = suma(cadera, por(unidad(muslo), LARGO.muslo));
  return { rodilla, tobillo: suma(rodilla, por(unidad(tibia), LARGO.tibia)), pie: unidad(pie) };
}

function montar(t: Tronco, brazos: [Brazo, Brazo], piernas: [Pierna, Pierna], { cabeza = 0, curva = 0 } = {}): Pose3D {
  // La cabeza asiente en el plano del tronco (positivo, barbilla al pecho).
  const cabezaArriba = suma(por(t.arriba, cos(cabeza)), por(t.adelante, sen(cabeza)));
  const cabezaAdelante = resta(por(t.adelante, cos(cabeza)), por(t.arriba, sen(cabeza)));
  const par = <T, U>(a: [T, T], f: (x: T) => U): [U, U] => [f(a[0]), f(a[1])];
  return {
    pelvis: t.pelvis, cuello: t.cuello, adelante: t.adelante, cabezaArriba, cabezaAdelante,
    hombro: par(brazos, (b) => b.hombro), codo: par(brazos, (b) => b.codo), mano: par(brazos, (b) => b.mano), muneca: par(brazos, (b) => b.muneca),
    cadera: t.cadera, rodilla: par(piernas, (p) => p.rodilla), tobillo: par(piernas, (p) => p.tobillo), pie: par(piernas, (p) => p.pie),
    agarre: par(brazos, (b) => b.agarre), plana: par(brazos, (b) => b.dedos), palma: par(brazos, (b) => b.palma),
    ...(curva ? { curva } : {}),
  };
}

const ambos = <T>(f: (i: 0 | 1, k: 1 | -1) => T): [T, T] => [f(0, 1), f(1, -1)];
const ABAJO: V3 = [0, -1, 0];

/** Los dos pies en el suelo, separados `ancho` y con las puntas un poco hacia fuera. */
const dePie = (t: Tronco, ancho = 0.12, puntas = 10, z = 0) =>
  ambos((i, k) => piernaA(t.cadera[i], [k * ancho, TOBILLO, z], [k * sen(puntas), 0, cos(puntas)], [k * sen(puntas), 0.1, 1]));

// ---------------------------------------------------------------- Movimientos

/** Abre los brazos y los cruza por delante; cada vez pasa por encima uno distinto. */
function brazosCruzados(u: number): Pose3D {
  const s = vaiven(u * 2);
  // Qué brazo va por encima: cambia mientras están abiertos (−1 … 1).
  const encima = Math.cos(2 * Math.PI * (u - 0.25));
  const t = tronco([0, DE_PIE - 0.012 - 0.008 * s, -0.012 * s], mezcla(-2, 3, s));
  const brazos = ambos((i, k) => {
    const az = mezcla(-20, 98, s); // 0 al costado, 90 al frente
    const dobla = mezcla(12, 74, s * s);
    const alza = mezcla(-6, k * encima > 0 ? -1 : -18, s);
    const hacia = (g: number, e: number): V3 => [k * cos(g) * cos(e), sen(e), sen(g) * cos(e)];
    // La palma mira hacia donde se dobla el codo y algo abajo: la muñeca no se retuerce por el camino.
    return brazoLibre(t, i, hacia(az, alza), hacia(az + dobla, alza), suma(hacia(az + dobla + 90, 0), [0, -0.45, 0]), 0.2);
  });
  return montar(t, brazos, dePie(t), { cabeza: mezcla(-3, 5, s), curva: mezcla(0.018, -0.022, s) });
}

/** Del muslo a detrás de la cabeza con los brazos estirados: la barra describe un arco. */
function pasarPalo(u: number): Pose3D {
  const s = repeticion(u, 0.04, 0.48, 0.54, 0.96);
  const f = mezcla(14, 196, s);
  const t = tronco([0, DE_PIE - 0.008, mezcla(0, 0.012, s)], mezcla(1, -4, s));
  const abre = 25;
  const brazos = ambos((i, k) => {
    // En el plano de cada brazo: giro `g` desde abajo hacia delante y arriba.
    const hacia = (g: number): V3 => [k * sen(abre), -cos(abre) * cos(g), cos(abre) * sen(g)];
    // El codo, casi recto: abajo se dobla hacia delante y arriba hacia la cabeza, como un brazo de verdad.
    const dentro = 85 * suave((f - 30) / 120);
    const adentro: V3 = [-k * cos(abre), -sen(abre) * cos(f), sen(abre) * sen(f)];
    const con = (g: number): V3 => suma(hacia(f + g * cos(dentro)), por(adentro, sen(g) * sen(dentro)));
    return brazoLibre(t, i, con(-4), con(5), [0, -sen(f), -cos(f)], 1);
  });
  return montar(t, brazos, dePie(t, 0.14), { cabeza: mezcla(4, -2, s), curva: mezcla(0, 0.024, s) });
}

/** A cuatro patas: la espalda se hunde mirando al frente y se redondea mirando al ombligo. */
function gatoCamello(u: number): Pose3D {
  // 0 espalda hundida, 1 redondeada; la cabeza llega un poco después que la espalda.
  const s = repeticion(u, 0.05, 0.43, 0.55, 0.93);
  const sc = repeticion(u, 0.05, 0.43, 0.55, 0.93, 0.035);
  const t = tronco([0, 0.05 + LARGO.muslo, mezcla(0.012, -0.022, s)], mezcla(80.5, 79, s));
  const piernas = ambos((i, k) => piernaA(t.cadera[i], [k * 0.11, 0.05, -LARGO.tibia + 0.005], [0, -0.12, -1], [k * 0.02, -1, 0.2]));
  const brazos = ambos((i, k) => brazoA(t, i, [k * 0.21, 0.015, LARGO.tronco - 0.07], [k * 0.08, 0, 1], ABAJO, [k * 0.35, 0, -1]));
  return montar(t, brazos, piernas, { cabeza: mezcla(-38, 42, sc), curva: mezcla(0.06, -0.078, s) });
}

/** Agarrado a un poste a su lado, la pierna de fuera va y viene como un péndulo. */
const POSTE: V3 = [0.6, 0, 0.14];
function balanceoPierna(u: number): Pose3D {
  const p = Math.cos(2 * Math.PI * u); // 1 delante, −1 detrás
  const muslo = 14 + 44 * p;
  // La rodilla se dobla al ir hacia atrás y al pasar por abajo (el pie no roza) y se estira delante.
  const dobla = 30 - 18 * Math.cos(2 * Math.PI * (u - 0.07));
  const t = tronco([0.03, DE_PIE - 0.006, -0.012 * p], 4 - 6 * p, 2.5);
  const hacia = (g: number): V3 => [-0.03, -cos(g), sen(g)];
  const tibia = muslo - dobla;
  const libre = piernaLibre(t.cadera[1], hacia(muslo), hacia(tibia), hacia(tibia + 78 - 6 * p));
  const apoyo = piernaA(t.cadera[0], [0.085, TOBILLO, 0], [0.1, 0, 1], [0.1, 0.1, 1]);
  const alPoste: V3 = [0.42, 0, 0.14];
  const agarrado = brazoA(t, 0, [POSTE[0], 1.1, POSTE[2]], alPoste, [-0.14, 0, 0.42], [0.2, -1, -0.5], 1);
  // El otro brazo compensa: va al contrario que la pierna.
  const b = -4 - 24 * Math.cos(2 * Math.PI * (u - 0.03));
  const alLado = (g: number): V3 => [-0.2, -cos(g), sen(g)];
  const suelto = brazoLibre(t, 1, alLado(b), alLado(b + 24), [1, 0, 0]);
  return montar(t, [agarrado, suelto], [apoyo, libre], { cabeza: -4 + 6 * p });
}

/** De frente a una barra, la pierna sale hacia fuera y cruza por delante de la otra. */
const BARRA_ALTA = 1.02;
const BARRA_Z = 0.44;
function balanceoLateral(u: number): Pose3D {
  const p = Math.cos(2 * Math.PI * u); // 1 fuera, −1 cruzada
  const abre = 9 + 29 * p;
  const delante = 15 - 7 * p;
  const dobla = 20 - 10 * Math.cos(2 * Math.PI * (u - 0.06));
  const t = tronco([-0.075 - 0.012 * p, DE_PIE - 0.008, -0.03], 5, -4 * p - 1.5);
  const hacia = (g: number): V3 => [sen(abre) * cos(g), -cos(abre) * cos(g), sen(g)];
  const libre = piernaLibre(t.cadera[0], hacia(delante), hacia(delante - dobla), [0.12 + 0.12 * p, -0.22, 1]);
  const apoyo = piernaA(t.cadera[1], [-0.1, TOBILLO, -0.03], [-0.12, 0, 1], [-0.1, 0.1, 1]);
  const brazos = ambos((i, k) => brazoA(t, i, [k * 0.25 - 0.05, BARRA_ALTA, BARRA_Z], [k * -0.05, -0.15, 1], [0, -1, 0], [k * 0.45, -1, -0.35], 1));
  return montar(t, brazos, [libre, apoyo], { cabeza: 3 });
}

/** Sentadilla profunda: la cadera va atrás y abajo y los brazos al frente hacen de contrapeso. */
function sentadilla(u: number): Pose3D {
  const s = repeticion(u, 0.04, 0.5, 0.57, 0.93);
  const c: V3 = [0, mezcla(DE_PIE - 0.012, 0.43, s), mezcla(-0.005, -0.235, Math.pow(s, 0.85))];
  const inclina = 3 + 37 * Math.pow(s, 0.9);
  const t = tronco(c, inclina);
  const piernas = dePie(t, 0.19, 18);
  const alza = mezcla(66, 92, s);
  const hacia = (k: number, g: number, m: number): V3 => [k * m, -cos(g), sen(g)];
  const brazos = ambos((i, k) => brazoLibre(t, i, hacia(k, alza - 3, 0.02), hacia(k, alza + 5, -0.1), ABAJO, 0.12));
  return montar(t, brazos, piernas, { cabeza: -inclina * 0.72, curva: 0.012 * s });
}

/** Manos en el pecho: la cadera va atrás, el tronco baja recto y las rodillas apenas se doblan. */
function bisagra(u: number): Pose3D {
  const s = repeticion(u, 0.04, 0.5, 0.57, 0.93);
  const inclina = mezcla(2, 76, s);
  const t = tronco([0, mezcla(DE_PIE - 0.012, 0.8, s), mezcla(0, -0.2, s)], inclina);
  const local = (x: number, y: number, z: number): V3 =>
    suma(suma(t.cuello, por(t.derecha, x)), suma(por(t.arriba, y), por(t.adelante, z)));
  const brazos = ambos((i, k) => brazoA(t, i, local(-k * 0.075, i ? -0.125 : -0.17, i ? 0.125 : 0.15),
    suma(por(t.derecha, -k), por(t.arriba, 0.22)), por(t.adelante, -1),
    suma(suma(por(t.derecha, k * 0.8), por(t.arriba, -1)), por(t.adelante, 0.1)), 0.25));
  return montar(t, brazos, dePie(t, 0.13, 6), { cabeza: -inclina * 0.4 });
}

/** Zancada corta frente a la pared: la rodilla de delante va hacia ella sin despegar el talón. */
const PARED_Z = 0.3;
function rodillaPared(u: number): Pose3D {
  const s = repeticion(u, 0.05, 0.42, 0.55, 0.92);
  const tibia = mezcla(6, 36, s);
  const muslo = mezcla(20, 37, s);
  // De abajo arriba: el pie no se mueve, gira el tobillo y de ahí salen la rodilla y la cadera.
  const pie: V3 = [-0.09, TOBILLO, 0];
  const rodilla = suma(pie, por([0, cos(tibia), sen(tibia)], LARGO.tibia));
  const cadera = suma(rodilla, por([0, cos(muslo), -sen(muslo)], LARGO.muslo));
  const t = tronco([cadera[0] + CADERA.ancho, cadera[1], cadera[2]], mezcla(5, 9, s));
  const delante = piernaA(t.cadera[1], pie, [0, 0, 1], [0, 0.2, 1]);
  // Detrás, sobre la punta: el talón sube un poco más al bajar.
  const talon = mezcla(28, 42, s);
  const punta: V3 = [0.1, -0.004, -0.27];
  const detras = piernaA(t.cadera[0], [0.1, punta[1] + 0.046 * cos(talon) + 0.13 * sen(talon), punta[2] - 0.13 * cos(talon) + 0.046 * sen(talon)],
    [0, -sen(talon), cos(talon)], [0.05, -0.2, 1]);
  const brazos = ambos((i, k) => brazoA(t, i, [k * 0.2, 1.17, PARED_Z - 0.016], [k * 0.05, 1, 0], [0, 0, 1], [k * 0.45, -1, -0.2]));
  return montar(t, brazos, [detras, delante], { cabeza: -4 });
}

/** Boca arriba: la cadera sube hasta alinear hombros y rodillas, aguanta un momento y baja despacio. */
function puente(u: number): Pose3D {
  const s = repeticion(u, 0.05, 0.36, 0.5, 0.94);
  const sube = mezcla(0, 23, s); // el tronco gira sobre los hombros, que no se mueven
  const base: V3 = [0, 0.115, -0.5];
  const t = tronco(suma(base, por([0, sen(sube), cos(sube)], LARGO.tronco)), -90 - sube);
  const piernas = ambos((i, k) => piernaA(t.cadera[i], [k * 0.12, TOBILLO, 0.36], [k * 0.08, 0, 1], [k * 0.05, 1, 0.3]));
  const brazos = ambos((i, k) => brazoA(t, i, [k * 0.3, 0.015, 0.075], [k * 0.1, 0, 1], ABAJO, [k * 0.6, -1, 0]));
  return montar(t, brazos, piernas, { cabeza: sube * 0.9, curva: 0.012 * s });
}

/** Boca arriba: se alargan un brazo y la pierna contraria; vuelve y cambia de lado. */
function bichoMuerto(u: number): Pose3D {
  const t = tronco([0, 0.115, 0.02], -90);
  // Lado 0 en la primera mitad del ciclo y lado 1 en la segunda.
  const estira = (lado: number) => repeticion(frac(u + (lado ? 0.5 : 0)) * 2 > 1 ? 0 : frac(u + (lado ? 0.5 : 0)) * 2, 0.05, 0.45, 0.55, 0.95);
  const brazos = ambos((i, k) => {
    const g = mezcla(92, 170, estira(i)); // 90 al techo, 180 detrás de la cabeza
    const hacia = (a: number): V3 => [k * 0.05, sen(a), cos(a)];
    return brazoLibre(t, i, hacia(g - 4), hacia(g + 5), [-k, 0, 0.35], 0.15);
  });
  const piernas = ambos((i, k) => {
    const e = estira(1 - i);
    const muslo = mezcla(92, 17, e);
    const tibia = mezcla(2, 10, e);
    const hacia = (a: number): V3 => [k * 0.03, sen(a), cos(a)];
    return piernaLibre(t.cadera[i], hacia(muslo), hacia(tibia), hacia(tibia + mezcla(68, 80, e)));
  });
  return montar(t, brazos, piernas, { cabeza: 6, curva: -0.008 });
}

export const MOVIMIENTOS_3D: Record<string, Movimiento3D & { ritmo: number }> = {
  'brazos-cruzados': { pose: brazosCruzados, giro: 20, alto: 0.12, ritmo: 3.6 },
  'pasar-palo': { pose: pasarPalo, giro: -38, alto: 0.1, ritmo: 4.4, palo: 0.62 },
  'gato-camello': { pose: gatoCamello, giro: -72, alto: 0.2, ritmo: 5.2 },
  'balanceo-pierna': {
    pose: balanceoPierna, giro: -66, alto: 0.1, ritmo: 1.9,
    fijo: { capsulas: [{ a: POSTE, b: [POSTE[0], 1.9, POSTE[2]], r: 0.022 }], cajas: [], discos: [] },
  },
  'balanceo-lateral': {
    pose: balanceoLateral, giro: 24, alto: 0.1, ritmo: 2.1,
    fijo: {
      capsulas: [
        { a: [-1.4, BARRA_ALTA, BARRA_Z], b: [1.4, BARRA_ALTA, BARRA_Z], r: 0.016 },
      ], cajas: [], discos: [],
    },
  },
  'sentadilla-sin-peso': { pose: sentadilla, giro: -58, alto: 0.12, ritmo: 3.6 },
  'bisagra-sin-peso': { pose: bisagra, giro: -76, alto: 0.1, ritmo: 3.6 },
  'rodilla-pared': {
    pose: rodillaPared, giro: -84, alto: 0.08, ritmo: 3.4,
    fijo: { capsulas: [], cajas: [{ c: [0, 0.95, PARED_Z + 0.03], u: [0, 1, 0], e: [1, 0, 0], h: [0.95, 0.03, 0.5] }], discos: [] },
  },
  'puente-sin-peso': { pose: puente, giro: -68, alto: 0.22, ritmo: 3.8 },
  'bicho-muerto': { pose: bichoMuerto, giro: -58, alto: 0.34, ritmo: 6.4 },
};
