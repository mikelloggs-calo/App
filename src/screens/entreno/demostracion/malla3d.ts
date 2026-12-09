// La malla de Mancu (modelo/mancu.py, hecha en Blender) y las matrices de sus 12 huesos para
// una postura de la app. Sin DOM ni WebGL: se prueba en Node.

import { MANO, cruz, huesos, largo, por, punto, resta, suma, unidad, type Pose3D, type V3 } from './mancu3d.ts';

export interface Hueso {
  nombre: string;
  /** Origen y final en reposo. */
  a: V3;
  b: V3;
  /** Marco de reposo por columnas: lado, eje, flexión (9 números). */
  marco: number[];
}

export interface Cabecera {
  vertices: number;
  triangulos: number;
  /** Caja de las posiciones (están cuantizadas a ella). */
  min: V3;
  max: V3;
  huesos: Hueso[];
  juntas: Record<string, V3>;
}

export interface Malla {
  cabecera: Cabecera;
  /**
   * 24 bytes por vértice: posición (4 × int16 cuantizado a la caja), normal (4 × int8),
   * huesos (4 × uint8), pesos (4 × uint8, suman 255) y material, músculo, fuerza y oclusión.
   */
  vertices: Uint8Array;
  triangulos: Uint16Array;
}

export const BYTES_VERTICE = 24;
/** Orden de los huesos en la malla y en el shader. */
export const HUESOS = ['tronco', 'cabeza', 'brazoD', 'antebrazoD', 'brazoI', 'antebrazoI',
  'musloD', 'tibiaD', 'pieD', 'musloI', 'tibiaI', 'pieI'] as const;
export const MATERIAL = { piel: 0, pantalon: 1, ojo: 2 } as const;

/** Lee mancu.bin: 'MNC1', largo de la cabecera JSON, cabecera, vértices y triángulos. */
export function leerMalla(datos: ArrayBuffer): Malla {
  const vista = new DataView(datos);
  const firma = String.fromCharCode(...new Uint8Array(datos, 0, 4));
  if (firma !== 'MNC1') throw new Error('mancu.bin: formato desconocido');
  const n = vista.getUint32(4, true);
  const cabecera = JSON.parse(new TextDecoder().decode(new Uint8Array(datos, 8, n))) as Cabecera;
  if (cabecera.huesos.map((h) => h.nombre).join() !== HUESOS.join()) throw new Error('mancu.bin: huesos distintos');
  const inicio = 8 + n;
  const vertices = new Uint8Array(datos, inicio, cabecera.vertices * BYTES_VERTICE);
  const triangulos = new Uint16Array(datos, inicio + vertices.byteLength, cabecera.triangulos * 3);
  return { cabecera, vertices, triangulos };
}

/** Posición de un vértice en reposo (para pruebas y para el encuadre). */
export function posicion(m: Malla, i: number): V3 {
  const v = new DataView(m.vertices.buffer, m.vertices.byteOffset + i * BYTES_VERTICE, 8);
  const { min, max } = m.cabecera;
  return [0, 1, 2].map((k) => min[k] + ((v.getInt16(k * 2, true) + 32768) / 65535) * (max[k] - min[k])) as V3;
}

/**
 * Matrices de los huesos (12 × mat4 por columnas) que llevan la malla de reposo a la postura:
 * M = T(origen) · F · E · Fʀᵀ · T(−origenʀ), con F el marco del hueso en la postura (las mismas
 * reglas que en reposo, mancu3d.ts → marco) y E el estiramiento a lo largo del hueso si la
 * postura lo tiene algo más largo o más corto que la malla.
 */
export function matricesHuesos(p: Pose3D, cab: Cabecera, salida = new Float32Array(16 * 12)): Float32Array {
  const H = huesos(p);
  const tomar = (arr: number[], i: number): V3 => [arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]];
  const ha = unidad(p.cabezaArriba);
  const hf = unidad(resta(p.cabezaAdelante, por(ha, punto(p.cabezaAdelante, ha))));
  // Por hueso: origen, final (null si no se estira) y marco en la postura.
  const poses: [V3, V3 | null, number[]][] = [
    [p.pelvis, p.cuello, H.torso],
    [p.cuello, null, [...cruz(ha, hf), ...ha, ...hf]],
  ];
  [0, 1].forEach((i) => {
    for (const k of [0, 1]) poses.push([tomar(H.A, i * 2 + k), tomar(H.B, i * 2 + k), H.M.slice((i * 2 + k) * 9, (i * 2 + k + 1) * 9)]);
  });
  [0, 1].forEach((i) => {
    const j = 4 + i * 2;
    poses.push([tomar(H.A, j), tomar(H.B, j), H.M.slice(j * 9, j * 9 + 9)]);
    const tibia = H.M.slice((j + 1) * 9, (j + 2) * 9);
    poses.push([tomar(H.A, j + 1), tomar(H.B, j + 1), tibia]);
    // Pie: eje de talón a punta; el lado, el de la tibia.
    const u = unidad(p.pie[i]);
    let w: V3 = [tibia[0], tibia[1], tibia[2]];
    w = unidad(resta(w, por(u, punto(w, u))));
    poses.push([p.tobillo[i], null, [...w, ...u, ...cruz(w, u)]]);
  });

  cab.huesos.forEach((h, n) => {
    const [a, b, F] = poses[n];
    const Fr = h.marco;
    const estira = b ? largo(resta(b, a)) / largo(resta(h.b, h.a)) : 1;
    // R = Σ s_k · F[:,k] · Fʀ[:,k]ᵀ
    const R = new Array<number>(9).fill(0);
    for (let k = 0; k < 3; k++) {
      const s = k === 1 ? estira : 1;
      for (let fila = 0; fila < 3; fila++) {
        for (let col = 0; col < 3; col++) R[col * 3 + fila] += s * F[k * 3 + fila] * Fr[k * 3 + col];
      }
    }
    const Ra: V3 = [0, 1, 2].map((f) => R[f] * h.a[0] + R[3 + f] * h.a[1] + R[6 + f] * h.a[2]) as V3;
    const t = resta(a, Ra);
    const o = n * 16;
    for (let col = 0; col < 3; col++) {
      for (let fila = 0; fila < 3; fila++) salida[o + col * 4 + fila] = R[col * 3 + fila];
      salida[o + col * 4 + 3] = 0;
    }
    salida[o + 12] = t[0]; salida[o + 13] = t[1]; salida[o + 14] = t[2]; salida[o + 15] = 1;
  });
  return salida;
}

/** La postura de reposo de la malla (para pruebas: sus matrices son la identidad). */
export function poseReposo(cab: Cabecera): Pose3D {
  const j = cab.juntas;
  const mano = (l: 'D' | 'I'): V3 => {
    const ante = resta(j['muneca' + l], j['codo' + l]);
    return suma(j['muneca' + l], por(unidad(ante), MANO));
  };
  const cabeza = cab.huesos[1];
  const ha = unidad(resta(cabeza.b, cabeza.a));
  return {
    pelvis: j.pelvis, cuello: j.cuello,
    adelante: [cab.huesos[0].marco[6], cab.huesos[0].marco[7], cab.huesos[0].marco[8]],
    cabezaArriba: ha, cabezaAdelante: [cabeza.marco[6], cabeza.marco[7], cabeza.marco[8]],
    hombro: [j.hombroD, j.hombroI], codo: [j.codoD, j.codoI], mano: [mano('D'), mano('I')],
    cadera: [j.caderaD, j.caderaI], rodilla: [j.rodillaD, j.rodillaI], tobillo: [j.tobilloD, j.tobilloI],
    pie: [unidad(resta(j.puntaD, j.tobilloD)), unidad(resta(j.puntaI, j.tobilloI))],
  };
}
