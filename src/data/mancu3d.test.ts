import { describe, expect, it } from 'vitest';
import { ESTIRAMIENTOS, TODAS } from '../screens/entreno/demostracion/variantes.ts';
import { readFileSync } from 'node:fs';
import {
  CADERA, GRUPOS, HOMBRO, LARGO, MANO, MAX, agarreDe, bits, camara, cruz, encuadre, equipo3D, huesos, ik3, largo, por, pose3D, poseEn,
  punto, resta, suma, unidad, type V3,
} from '../screens/entreno/demostracion/mancu3d.ts';
import { VERTICES_PIEL } from '../screens/entreno/demostracion/mancu.glsl.ts';
import {
  BYTES_VERTICE, HUESOS, leerMalla, matricesHuesos, mediosHombros, munecas, posicion, poseReposo,
} from '../screens/entreno/demostracion/malla3d.ts';

const todas = { ...TODAS, ...ESTIRAMIENTOS };
const FASES = [0, 0.2, 0.5, 0.8, 1];
const dist = (a: V3, b: V3) => largo(resta(a, b));
const finitos = (o: unknown): boolean =>
  Array.isArray(o) ? o.every(finitos) : typeof o === 'object' && o ? Object.values(o).every(finitos) : typeof o !== 'number' || Number.isFinite(o);

describe('Mancu en 3D', () => {
  it('la cinemática inversa respeta los largos y se dobla hacia el polo', () => {
    const [m, f] = ik3([0, 1, 0], [0, 0.6, 0.3], 0.4, 0.4, [0, 1, 1]);
    expect(dist([0, 1, 0], m)).toBeCloseTo(0.4, 5);
    expect(dist(m, f)).toBeCloseTo(0.4, 5);
    expect(m[2]).toBeGreaterThan(0.15);
    // Fuera de alcance: se estira hacia el objetivo sin pasarse.
    const [, lejos] = ik3([0, 0, 0], [0, 0, 5], 0.4, 0.4, [0, 1, 0]);
    expect(lejos[2]).toBeGreaterThan(0.79);
    expect(lejos[2]).toBeLessThan(0.8);
  });

  it('cada postura de cada animación tiene huesos del largo fijo y números finitos', () => {
    for (const [nombre, v] of Object.entries(todas)) {
      for (const s of FASES) {
        const p = pose3D(v, s);
        expect(finitos(p), nombre).toBe(true);
        for (const i of [0, 1]) {
          expect(dist(p.hombro[i], p.codo[i]), nombre).toBeCloseTo(LARGO.brazo, 4);
          // Apoyada en el suelo, la mano se dobla en la muñeca: ya no sigue la línea del antebrazo.
          if (p.muneca) expect(dist(p.codo[i], p.muneca[i]), nombre).toBeCloseTo(LARGO.antebrazo - MANO, 4);
          else if (p.plana?.[i]) expect(p.mano[i][1], nombre).toBeCloseTo(0.015, 4);
          else expect(dist(p.codo[i], p.mano[i]), nombre).toBeCloseTo(LARGO.antebrazo, 4);
          expect(dist(p.cadera[i], p.rodilla[i]), nombre).toBeCloseTo(LARGO.muslo, 4);
          expect(dist(p.rodilla[i], p.tobillo[i]), nombre).toBeCloseTo(LARGO.tibia, 4);
        }
        expect(dist(p.pelvis, p.cuello), nombre).toBeCloseTo(LARGO.tronco - CADERA.bajo, 3);
      }
    }
  });

  it('nadie atraviesa el suelo ni sale volando del encuadre', () => {
    for (const [nombre, v] of Object.entries(todas)) {
      const e = encuadre(v, []);
      expect(finitos(e) && finitos(camara(e)), nombre).toBe(true);
      expect(e.distancia, nombre).toBeGreaterThan(1);
      expect(e.distancia, nombre).toBeLessThan(8);
      for (const s of FASES) {
        const p = pose3D(v, s);
        if (!v.sinSuelo) for (const q of [p.pelvis, ...p.rodilla, ...p.tobillo, ...p.mano]) expect(q[1], nombre).toBeGreaterThan(-0.02);
        // La cámara apunta a Mancu: la pelvis queda cerca del centro del encuadre.
        expect(dist(p.pelvis, e.objetivo), nombre).toBeLessThan(e.distancia * 0.5);
      }
    }
  });

  it('las rodillas van hacia delante al sentarse (no se arrodilla en el asiento)', () => {
    for (const nombre of ['empuje-horizontal:maquina', 'extension-rodilla', 'curl-biceps:maquina', 'gemelos-sentado', 'aperturas:maquina']) {
      const p = pose3D(todas[nombre], 0);
      for (const i of [0, 1]) {
        expect(p.rodilla[i][1] - p.cadera[i][1], nombre).toBeGreaterThan(-0.12);
        expect(p.rodilla[i][2] - p.cadera[i][2], nombre).toBeGreaterThan(0.25);
      }
    }
  });

  it('el material cabe en el shader y va en las manos', () => {
    for (const [nombre, v] of Object.entries(todas)) {
      for (const s of FASES) {
        const p = pose3D(v, s);
        const eq = equipo3D(v, s, p);
        expect(eq.capsulas.length, nombre).toBeLessThanOrEqual(MAX.capsulas);
        expect(eq.cajas.length, nombre).toBeLessThanOrEqual(MAX.cajas);
        expect(eq.discos.length, nombre).toBeLessThanOrEqual(MAX.discos);
        expect(finitos(eq), nombre).toBe(true);
      }
    }
    // Las mancuernas, en cada mano.
    const v = todas['curl-biceps:mancuerna'];
    const p = pose3D(v, 0.5);
    const eq = equipo3D(v, 0.5, p);
    for (const m of p.mano) expect(eq.capsulas.some((c) => dist(m, [(c.a[0] + c.b[0]) / 2, (c.a[1] + c.b[1]) / 2, (c.a[2] + c.b[2]) / 2]) < 0.01)).toBe(true);
  });

  it('los marcos de los huesos son ortonormales, los brazos nunca en espejo y las piernas con el lado hacia fuera', () => {
    for (const [nombre, v] of Object.entries(todas)) {
      const p = pose3D(v, 0.5);
      const h = huesos(p);
      expect(h.A.length).toBe(24);
      expect(h.M.length).toBe(72);
      for (let k = 0; k < 8; k++) {
        const m = h.M.slice(k * 9, k * 9 + 9);
        const col = (j: number): V3 => [m[j * 3], m[j * 3 + 1], m[j * 3 + 2]];
        for (const j of [0, 1, 2]) expect(largo(col(j)), nombre).toBeCloseTo(1, 4);
        if (k < 4) {
          // Brazos: el sentido de los ejes es siempre el de su lado, también cruzados o por encima.
          expect(punto(cruz(col(1), col(2)), col(0)), `${nombre} hueso ${k}`).toBeCloseTo(k < 2 ? -1 : 1, 4);
          continue;
        }
        // Pierna derecha (huesos 4 y 5) hacia +derecha del tronco; izquierda al revés.
        const derecha: V3 = [h.torso[0], h.torso[1], h.torso[2]];
        const signo = [4, 5].includes(k) ? 1 : -1;
        expect(signo * (col(0)[0] * derecha[0] + col(0)[1] * derecha[1] + col(0)[2] * derecha[2]), `${nombre} hueso ${k}`).toBeGreaterThanOrEqual(-1e-6);
      }
    }
  });

  it('los músculos del shader coinciden con los de la figura', () => {
    expect(GRUPOS).toHaveLength(13);
    expect(bits(['pecho'])).toBe(1);
    expect(bits(['tibial', 'pecho'])).toBe((1 << 12) | 1);
    expect(VERTICES_PIEL).toContain(`uniform mat4 uHuesos[${HUESOS.length}]`);
    expect(VERTICES_PIEL).toContain(`musculo < ${GRUPOS.length}`);
  });
});

describe('Manos y espalda de Mancu', () => {
  it('agarra lo que sujeta, apoya la mano plana en el suelo y si no la relaja', () => {
    for (const n of ['curl-biceps:mancuerna', 'tiron-vertical:corporal', 'face-pull', 'sentadilla', 'extension-triceps:corporal']) {
      expect(agarreDe(todas[n]), n).toEqual([1, 1]);
    }
    for (const n of ['empuje-horizontal:corporal', 'gato-camello', 'puente-sin-peso']) {
      expect(agarreDe(todas[n]), n).toEqual([0, 0]);
      for (const s of FASES) {
        const p = pose3D(todas[n], s);
        for (const i of [0, 1]) {
          const u = p.plana?.[i];
          expect(u, n).toBeTruthy();
          expect(Math.abs(u![1]), n).toBeLessThan(1e-9);
          expect(largo(u!), n).toBeCloseTo(1, 6);
        }
      }
    }
    // En la flexión los dedos apuntan hacia delante, como la cabeza; en el puente, hacia los pies.
    const flexion = pose3D(todas['empuje-horizontal:corporal'], 0.5);
    expect(punto(flexion.plana![0]!, resta(flexion.cuello, flexion.pelvis))).toBeGreaterThan(0);
    const puente = pose3D(todas['puente-sin-peso'], 0.5);
    expect(punto(puente.plana![0]!, resta(puente.cuello, puente.pelvis))).toBeLessThan(0);
  });

  it('la espalda se redondea y se arquea poco a poco', () => {
    const v = todas['gato-camello'];
    expect(pose3D(v, 0).curva).toBeGreaterThan(0);
    expect(pose3D(v, 1).curva).toBeLessThan(0);
    expect(Math.abs(pose3D(v, 0.5).curva ?? 0)).toBeLessThan(0.04);
    expect(pose3D(todas['sentadilla'], 0.5).curva).toBeUndefined();
    for (const n of Object.keys(todas)) {
      for (const s of FASES) expect(Math.abs(pose3D(todas[n], s).curva ?? 0), n).toBeLessThan(0.08);
    }
  });
});

describe('La malla de Mancu (modelo/mancu.py)', () => {
  const archivo = readFileSync(new URL('../screens/entreno/demostracion/mancu.bin', import.meta.url));
  const malla = leerMalla(archivo.buffer.slice(archivo.byteOffset, archivo.byteOffset + archivo.byteLength));
  const { cabecera: cab } = malla;
  const aplicar = (M: Float32Array, n: number, p: V3): V3 => {
    const o = n * 16;
    return [0, 1, 2].map((f) => M[o + f] * p[0] + M[o + 4 + f] * p[1] + M[o + 8 + f] * p[2] + M[o + 12 + f]) as V3;
  };

  it('se lee entera y cada vértice es coherente', () => {
    expect(cab.vertices).toBeLessThan(65536);
    expect(malla.vertices.byteLength).toBe(cab.vertices * BYTES_VERTICE);
    expect(Math.max(...malla.triangulos)).toBeLessThan(cab.vertices);
    const musculos = new Set<number>();
    for (let i = 0; i < cab.vertices; i++) {
      const v = malla.vertices.subarray(i * BYTES_VERTICE, (i + 1) * BYTES_VERTICE);
      expect(v[12] < 12 && v[13] < 12 && v[14] < 12 && v[15] < 12).toBe(true);
      expect(v[16] + v[17] + v[18] + v[19]).toBe(255);
      expect([0, 1, 2]).toContain(v[20]);
      if (v[21] !== 255) musculos.add(v[21]);
    }
    // Cada músculo de la app tiene su zona en la piel.
    expect([...musculos].sort((a, b) => a - b)).toEqual(GRUPOS.map((_, i) => i));
    const pies = posicion(malla, 0);
    expect(finitos(pies)).toBe(true);
  });

  it('la mano cerrada, el giro del antebrazo y la espalda solo tocan su zona', () => {
    const vista = new DataView(malla.vertices.buffer, malla.vertices.byteOffset, malla.vertices.byteLength);
    const j = cab.juntas;
    let mano = 0;
    for (let i = 0; i < cab.vertices; i++) {
      const o = i * BYTES_VERTICE;
      const p = posicion(malla, i);
      const codigo = vista.getInt16(o + 30, true);
      const lado = codigo & 3;
      const altura = (codigo >> 2) / 4000;
      expect(altura).toBeGreaterThanOrEqual(0);
      expect(altura).toBeLessThanOrEqual(1);
      const mueve = [0, 1, 2].some((k) => vista.getInt16(o + 24 + k * 2, true) !== 0);
      if (mueve) {
        // Lo que se cierra está en la mano de su lado, pasada la muñeca.
        expect([1, 2]).toContain(lado);
        const muneca = lado === 1 ? j.munecaD : j.munecaI;
        expect(dist(p, muneca)).toBeLessThan(0.2);
        mano++;
      }
      // El giro del antebrazo: con el signo de su lado y nada lejos del brazo.
      const giro = vista.getInt16(o + 6, true) / 32767;
      if (giro !== 0) {
        const [c, m] = giro > 0 ? [j.codoD, j.munecaD] : [j.codoI, j.munecaI];
        expect(Math.min(dist(p, c), dist(p, m)) < 0.3 || dist(p, m) < 0.2).toBe(true);
      }
    }
    expect(mano).toBeGreaterThan(300);
    expect(cab.agarre).toBeGreaterThan(0);
  });

  it('la mano apoyada queda con la palma abajo y los dedos hacia donde se pide', () => {
    const girar = (v: V3, k: V3, a: number): V3 =>
      suma(suma(por(v, Math.cos(a)), por(cruz(k, v), Math.sin(a))), por(k, punto(k, v) * (1 - Math.cos(a))));
    for (const n of ['empuje-horizontal:corporal', 'gato-camello', 'puente-sin-peso']) {
      const p = pose3D(todas[n], 0.3);
      const giros = munecas(p, cab);
      const M = matricesHuesos(p, cab);
      (['D', 'I'] as const).forEach((l, i) => {
        // Lo mismo que el sombreador: la muñeca, el giro del antebrazo y el hueso.
        const brazo = unidad(resta(cab.juntas['muneca' + l], cab.juntas['codo' + l]));
        const doblez = [...giros.slice(2 + i * 3, 5 + i * 3)] as V3;
        const rotar = (v: V3) => girar(largo(doblez) > 1e-5 ? girar(v, unidad(doblez), largo(doblez)) : v, brazo, giros[i]);
        const R = (v: V3): V3 => [0, 1, 2].map((f) => {
          const o = (3 + i * 2) * 16;
          return M[o + f] * v[0] + M[o + 4 + f] * v[1] + M[o + 8 + f] * v[2];
        }) as V3;
        const dedos = unidad(R(rotar(cab.manos[l].eje)));
        const palma = unidad(R(rotar(cab.manos[l].palma)));
        expect(punto(dedos, p.plana![i]!), `${n} ${l}`).toBeGreaterThan(0.85);
        expect(-palma[1], `${n} ${l}`).toBeGreaterThan(0.85);
      });
    }
    // Sin manos apoyadas, nada gira.
    expect([...munecas(pose3D(todas['gemelo'], 0.5), cab)]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('en su postura de reposo los huesos no mueven nada', () => {
    const M = matricesHuesos(poseReposo(cab), cab);
    for (let n = 0; n < HUESOS.length; n++) {
      for (let k = 0; k < 16; k++) expect(M[n * 16 + k], `${HUESOS[n]} ${k}`).toBeCloseTo(k % 5 === 0 ? 1 : 0, 3);
    }
  });

  it('el esqueleto de la app es el de la malla (sin estirarla casi)', () => {
    const j = cab.juntas;
    const arriba = resta(j.cuello, j.pelvis);
    expect(Math.abs(j.cuello[1] - j.hombroD[1] - HOMBRO.bajo)).toBeLessThan(0.015);
    expect(Math.abs(j.hombroD[0] - HOMBRO.ancho)).toBeLessThan(0.015);
    expect(Math.abs(j.pelvis[1] - j.caderaD[1] - CADERA.bajo)).toBeLessThan(0.01);
    expect(Math.abs(j.caderaD[0] - CADERA.ancho)).toBeLessThan(0.01);
    const proporcion = (app: number, malla: number) => expect(Math.abs(app / malla - 1)).toBeLessThan(0.08);
    proporcion(LARGO.tronco, largo(arriba));
    proporcion(LARGO.brazo, dist(j.hombroD, j.codoD));
    proporcion(LARGO.antebrazo - MANO, dist(j.codoD, j.munecaD));
    proporcion(LARGO.muslo, dist(j.caderaD, j.rodillaD));
    proporcion(LARGO.tibia, dist(j.rodillaD, j.tobilloD));
    // De pie, el tobillo queda a la altura del de la malla: los pies pisan el suelo.
    const p = pose3D(todas['sentadilla'], 0);
    for (const t of p.tobillo) expect(Math.abs(t[1] - j.tobilloD[1])).toBeLessThan(0.01);
  });

  it('cada hueso lleva sus articulaciones a las de la postura', () => {
    for (const nombre of ['sentadilla', 'empuje-horizontal', 'tiron-vertical', 'zancadas', 'curl-biceps:mancuerna', 'elevacion-lateral', 'core-estabilidad']) {
      const p = pose3D(todas[nombre], 0.5);
      const M = matricesHuesos(p, cab);
      const j = cab.juntas;
      const cerca = (a: V3, b: V3, que: string) => expect(dist(a, b), `${nombre}: ${que}`).toBeLessThan(0.002);
      cerca(aplicar(M, 0, j.pelvis), p.pelvis, 'pelvis');
      cerca(aplicar(M, 0, j.cuello), p.cuello, 'cuello');
      cerca(aplicar(M, 2, j.hombroD), p.hombro[0], 'hombro');
      cerca(aplicar(M, 2, j.codoD), p.codo[0], 'codo (brazo)');
      cerca(aplicar(M, 3, j.codoD), p.codo[0], 'codo (antebrazo)');
      cerca(aplicar(M, 6, j.caderaD), p.cadera[0], 'cadera');
      cerca(aplicar(M, 7, j.rodillaD), p.rodilla[0], 'rodilla');
      cerca(aplicar(M, 7, j.tobilloD), p.tobillo[0], 'tobillo (tibia)');
      cerca(aplicar(M, 8, j.tobilloD), p.tobillo[0], 'tobillo (pie)');
      cerca(aplicar(M, 10, j.tobilloI), p.tobillo[1], 'tobillo izquierdo');
    }
  });

  it('el hombro gira la mitad que el brazo y no salta en ningún movimiento', () => {
    for (const [nombre, v] of Object.entries(todas)) {
      let antes: Float32Array | null = null;
      for (let n = 0; n <= 120; n++) {
        const p = poseEn(v, n / 120);
        const H = mediosHombros(p, cab, matricesHuesos(p, cab));
        for (const i of [0, 1]) {
          expect(dist(aplicar(H, i, cab.juntas[i ? 'hombroI' : 'hombroD']), p.hombro[i]), nombre).toBeLessThan(0.001);
          for (const k of [0, 1, 2]) expect(Math.hypot(...H.slice(i * 16 + k * 4, i * 16 + k * 4 + 3)), nombre).toBeCloseTo(1, 3);
        }
        if (antes) for (let k = 0; k < 32; k++) expect(Math.abs(H[k] - antes[k]), `${nombre} ${n}`).toBeLessThan(0.35);
        antes = H;
      }
    }
  });
});
