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
  /** Metros por unidad de lo que se mueve al cerrar la mano. */
  agarre: number;
  /** Manos en reposo: hacia los nudillos y hacia donde mira la palma. */
  manos: Record<'D' | 'I', { eje: V3; palma: V3 }>;
}

export interface Malla {
  cabecera: Cabecera;
  /**
   * 36 bytes por vértice: posición (3 × int16 cuantizado a la caja, y cuánto sigue el giro del
   * antebrazo: ±32767 en la muñeca, + derecha), normal (3 × int8, y cuánto es mano × 127),
   * huesos (4 × uint8), pesos (4 × uint8, suman 255), material, músculo, fuerza y oclusión,
   * lo que se mueve al cerrar la mano (3 × int16 × `agarre` m, y su lado: 1 derecha,
   * 2 izquierda) y la normal con la mano cerrada (4 × int8).
   */
  vertices: Uint8Array;
  triangulos: Uint16Array;
}

export const BYTES_VERTICE = 36;
/** Orden de los huesos en la malla y en el shader. */
export const HUESOS = ['tronco', 'cabeza', 'brazoD', 'antebrazoD', 'brazoI', 'antebrazoI',
  'musloD', 'tibiaD', 'pieD', 'musloI', 'tibiaI', 'pieI'] as const;
export const MATERIAL = { piel: 0, pantalon: 1, ojo: 2 } as const;

/** Lee mancu.bin: 'MNC2', largo de la cabecera JSON, cabecera, vértices y triángulos. */
export function leerMalla(datos: ArrayBuffer): Malla {
  const vista = new DataView(datos);
  const firma = String.fromCharCode(...new Uint8Array(datos, 0, 4));
  if (firma !== 'MNC2') throw new Error('mancu.bin: formato desconocido');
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

/**
 * Medio hueso de cada hombro (2 × mat4): a mitad de giro entre el tronco y el brazo. Con el brazo
 * por encima de la cabeza el giro llega a 180° y mezclar solo los dos huesos aplasta el deltoides;
 * el sombreador pasa por este, así que cada tramo gira la mitad.
 *
 * El giro se parte en lo que el brazo se levanta y lo que gira sobre sí mismo. El hombro solo se
 * levanta; lo otro se reparte por el brazo, de nada en el hombro a todo en el codo, como en un
 * cuerpo de verdad (si no, la piel del hombro se retuerce y se rompe). Por eso, además, deja en
 * `brazos` las matrices de los brazos sin ese giro y en `giros` cuánto es (radianes).
 */
export function mediosHombros(p: Pose3D, cab: Cabecera, M: Float32Array, salida = new Float32Array(32), brazos = new Float32Array(32), giros = new Float32Array(2)): Float32Array {
  const col = (n: number, k: number): V3 => [M[n * 16 + k * 4], M[n * 16 + k * 4 + 1], M[n * 16 + k * 4 + 2]];
  /** Ejes de reposo llevados por el hueso `n`, sin su estiramiento. */
  const ejes = (n: number): [V3, V3, V3] => {
    const a = unidad(col(n, 0));
    const c = unidad(cruz(a, col(n, 1)));
    return [a, cruz(c, a), c];
  };
  const llevar = (E: [V3, V3, V3], x: V3): V3 => suma(suma(por(E[0], x[0]), por(E[1], x[1])), por(E[2], x[2]));
  const girar = (eje: V3, ang: number, x: V3): V3 =>
    suma(suma(por(x, Math.cos(ang)), por(cruz(eje, x), Math.sin(ang))), por(eje, punto(eje, x) * (1 - Math.cos(ang))));
  const T = ejes(0);
  const enTronco = (x: V3): V3 => [punto(x, T[0]), punto(x, T[1]), punto(x, T[2])];
  [0, 1].forEach((i) => {
    const lado = i === 0 ? 1 : -1;
    const j = cab.juntas[i ? 'hombroI' : 'hombroD'];
    const reposo = unidad(resta(cab.juntas[i ? 'codoI' : 'codoD'], j));
    const B = ejes(2 + i * 2);
    // Lo que se levanta: de la dirección de reposo a la de ahora, por el camino corto.
    const u = unidad(enTronco(llevar(B, reposo)));
    const eje = cruz(reposo, u);
    const sube = Math.atan2(largo(eje), punto(reposo, u));
    const e = largo(eje) > 1e-5 ? unidad(eje) : unidad(cruz(reposo, [0, 0, 1]));
    // Lo que gira sobre sí mismo. Por encima de la cabeza llega a −180°: el corte queda lejos, en 155°.
    const ref = unidad(cruz(reposo, [0, 0, 1]));
    const [antes, ahora] = [girar(e, sube, ref), enTronco(llevar(B, ref))];
    let gira = Math.atan2(punto(cruz(antes, ahora), u), punto(antes, ahora)) * lado;
    if (gira > 2.7) gira -= 2 * Math.PI;
    gira *= lado;
    giros[i] = gira;
    ([[salida, sube / 2], [brazos, sube]] as const).forEach(([destino, angulo]) => {
      const H = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).map((x) => llevar(T, girar(e, angulo, x))) as [V3, V3, V3];
      const t = resta(p.hombro[i], llevar(H, j));
      destino.set([...H[0], 0, ...H[1], 0, ...H[2], 0, ...t, 1], i * 16);
    });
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

const girar = (v: V3, k: V3, a: number): V3 =>
  suma(suma(por(v, Math.cos(a)), por(cruz(k, v), Math.sin(a))), por(k, punto(k, v) * (1 - Math.cos(a))));

/** Eje de la muñeca en reposo (doblar la mano hacia la palma es girar en positivo). */
export function ejeMuneca(cab: Cabecera, lado: 'D' | 'I'): V3 {
  const { eje, palma } = cab.manos[lado];
  return unidad(cruz(eje, palma));
}

/**
 * Giro del antebrazo y doblez de la muñeca de cada mano (radianes; [giroD, giroI, doblaD, doblaI])
 * para que una mano orientada (Pose3D.plana) quede con los dedos hacia donde se pide y la palma
 * abajo (o hacia Pose3D.palma). El sombreador los aplica en reposo, antes de los huesos: primero la muñeca, después
 * el giro del antebrazo, mayor cuanto más cerca de la muñeca.
 */
export function munecas(p: Pose3D, cab: Cabecera, salida = new Float32Array(4)): Float32Array {
  salida.fill(0);
  if (!p.plana) return salida;
  const H = huesos(p);
  (['D', 'I'] as const).forEach((lado, i) => {
    const u = p.plana?.[i];
    if (!u) return;
    const F = H.M.slice((i * 2 + 1) * 9, (i * 2 + 2) * 9);
    const Fr = cab.huesos[3 + i * 2].marco;
    // De la postura al reposo del antebrazo: Rᵀ·y = Σ Fʀ_k (F_k · y).
    const aReposo = (y: V3): V3 => [0, 1, 2].reduce<V3>((acc, k) => suma(acc, por(
      [Fr[k * 3], Fr[k * 3 + 1], Fr[k * 3 + 2]], punto([F[k * 3], F[k * 3 + 1], F[k * 3 + 2]], y))), [0, 0, 0]);
    const dedos = aReposo(u);
    const abajo = aReposo(p.palma?.[i] ?? [0, -1, 0]);
    const { eje, palma } = cab.manos[lado];
    const flexion = ejeMuneca(cab, lado);
    const brazo: V3 = unidad(resta(cab.juntas['muneca' + lado], cab.juntas['codo' + lado]));
    const error = (g: number, d: number) => {
      const e = girar(girar(eje, flexion, d), brazo, g);
      const n = girar(girar(palma, flexion, d), brazo, g);
      return -punto(e, dedos) - 1.2 * punto(n, abajo);
    };
    // Búsqueda en rejilla y dos refinados: giro en ±170°, muñeca en ±100°.
    let mejor = [0, 0, Infinity];
    const buscar = (g0: number, d0: number, paso: number, n: number) => {
      for (let a = -n; a <= n; a++) {
        for (let b = -n; b <= n; b++) {
          const g = g0 + a * paso;
          const d = d0 + b * paso;
          if (Math.abs(g) > 3 || Math.abs(d) > 1.75) continue;
          const e = error(g, d);
          if (e < mejor[2]) mejor = [g, d, e];
        }
      }
    };
    buscar(0, 0, 0.17, 17);
    buscar(mejor[0], mejor[1], 0.035, 5);
    buscar(mejor[0], mejor[1], 0.008, 5);
    salida[i] = mejor[0];
    salida[2 + i] = mejor[1];
  });
  return salida;
}
