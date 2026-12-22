// Solo para las pruebas: la piel de Mancu calculada aquí igual que en el sombreador (mancu.glsl.ts),
// para medir de verdad qué toca, qué atraviesa y si cambia de proporciones.
import { readFileSync } from 'node:fs';
import { cruz, largo, por, punto, resta, suma, unidad, type Pose3D, type V3 } from '../screens/entreno/demostracion/mancu3d.ts';
import { BYTES_VERTICE, leerMalla, matricesHuesos, mediosHombros, munecas, posicion } from '../screens/entreno/demostracion/malla3d.ts';

const archivo = readFileSync('src/screens/entreno/demostracion/mancu.bin');
const malla = leerMalla(archivo.buffer.slice(archivo.byteOffset, archivo.byteOffset + archivo.byteLength) as ArrayBuffer);
export const cabecera = malla.cabecera;

interface Vertice {
  p: V3;
  huesos: number[];
  pesos: number[];
  /** Hueso que más manda. */
  parte: string;
  giro: number; mano: number; agarre: V3; lado: number; alto: number; curva: number;
}

const dv = new DataView(malla.vertices.buffer, malla.vertices.byteOffset, malla.vertices.byteLength);
/** Uno de cada tres vértices: de sobra para medir. */
export const VERTICES: Vertice[] = [];
for (let i = 0; i < cabecera.vertices; i += 3) {
  const o = i * BYTES_VERTICE;
  const huesos = [0, 1, 2, 3].map((k) => dv.getUint8(o + 12 + k));
  const pesos = [0, 1, 2, 3].map((k) => dv.getUint8(o + 16 + k) / 255);
  const w = dv.getInt16(o + 30, true);
  VERTICES.push({
    p: posicion(malla, i) as V3, huesos, pesos,
    parte: cabecera.huesos[huesos[pesos.indexOf(Math.max(...pesos))]].nombre,
    giro: dv.getInt16(o + 6, true) / 32767, mano: Math.max(0, dv.getInt8(o + 11) / 127),
    agarre: [0, 1, 2].map((k) => dv.getInt16(o + 24 + k * 2, true) * cabecera.agarre) as V3,
    lado: w % 4, alto: Math.floor(w / 4 + 0.01) / 4000, curva: Math.max(0, dv.getInt8(o + 35) / 127),
  });
}

const girar = (v: V3, k: V3, a: number): V3 =>
  suma(suma(por(v, Math.cos(a)), por(cruz(k, v), Math.sin(a))), por(k, punto(k, v) * (1 - Math.cos(a))));
const aplicar = (M: Float32Array, i: number, q: V3): V3 =>
  [0, 1, 2].map((k) => M[i * 16 + k] * q[0] + M[i * 16 + 4 + k] * q[1] + M[i * 16 + 8 + k] * q[2] + M[i * 16 + 12 + k]) as V3;

/** Dónde queda cada vértice de VERTICES en la postura. */
export function piel(p: Pose3D): V3[] {
  const M = matricesHuesos(p, cabecera);
  const [brazos, giros] = [new Float32Array(32), new Float32Array(2)];
  const medios = mediosHombros(p, cabecera, M, new Float32Array(32), brazos, giros);
  const W = munecas(p, cabecera);
  const { juntas } = cabecera;
  const adelante = cabecera.huesos[0].marco.slice(6, 9) as V3;
  return VERTICES.map((v) => {
    let q = v.lado ? suma(v.p, por(v.agarre, p.agarre?.[v.lado - 1] ?? 0)) : v.p;
    q = suma(q, por(adelante, (p.curva ?? 0) * v.curva * 4 * v.alto * (1 - v.alto)));
    if (v.giro) {
      const s = v.giro > 0 ? 0 : 1;
      const L = s ? 'I' : 'D';
      const [mu, co] = [juntas[`muneca${L}`], juntas[`codo${L}`]];
      const d = [...W.slice(2 + s * 3, 5 + s * 3)] as V3;
      if (largo(d) > 1e-5) q = suma(mu, girar(resta(q, mu), unidad(d), largo(d) * v.mano));
      q = suma(co, girar(resta(q, co), unidad(resta(mu, co)), W[s] * Math.abs(v.giro)));
    }
    let r: V3 = [0, 0, 0];
    const h = [0, 0, 0];
    v.huesos.forEach((b, k) => {
      if (b === 0 || b === 2 || b === 4) h[b / 2] += v.pesos[k];
      else r = suma(r, por(aplicar(M, b, q), v.pesos[k]));
    });
    const [tronco, brazo] = [h[0], h[1] + h[2]];
    if (!brazo) return suma(r, por(aplicar(M, 0, q), tronco));
    const l = h[1] > h[2] ? 0 : 1;
    const [S, C] = [juntas[l ? 'hombroI' : 'hombroD'], juntas[l ? 'codoI' : 'codoD']];
    const e = resta(C, S);
    const total = tronco + brazo;
    const f = brazo / total;
    const x = Math.min(1, Math.max(0, (punto(resta(q, S), e) / punto(e, e) - 0.1) / 0.85));
    const girado = suma(S, girar(resta(q, S), unidad(e), giros[l] * x * x * (3 - 2 * x)));
    r = suma(r, por(aplicar(M, 0, q), total * Math.max(0, 1 - 2 * f)));
    r = suma(r, por(aplicar(medios, l, q), total * (1 - Math.abs(2 * f - 1))));
    return suma(r, por(aplicar(brazos, l, girado), total * Math.max(0, 2 * f - 1)));
  });
}

/** Cuánto se mete un punto en una caja o un disco (metros; negativo, fuera). */
export const dentroCaja = (q: V3, c: { c: V3; u: V3; e: V3; h: V3 }): number => {
  const d = resta(q, c.c);
  return Math.min(c.h[0] - Math.abs(punto(d, c.u)), c.h[1] - Math.abs(punto(d, cruz(c.e, c.u))), c.h[2] - Math.abs(punto(d, c.e)));
};
export const dentroDisco = (q: V3, c: { c: V3; e: V3; r: number; h: number }): number => {
  const d = resta(q, c.c);
  const a = punto(d, c.e);
  return Math.min(c.h - Math.abs(a), c.r - largo(resta(d, por(c.e, a))));
};
