import { describe, expect, it } from 'vitest';
import { ESTIRAMIENTOS, TODAS } from '../screens/entreno/demostracion/variantes.ts';
import {
  GRUPOS, LARGO, MAX, bits, camara, encuadre, equipo3D, huesos, ik3, largo, pose3D, resta, type V3,
} from '../screens/entreno/demostracion/mancu3d.ts';
import { FRAGMENTOS } from '../screens/entreno/demostracion/mancu.glsl.ts';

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
          expect(dist(p.codo[i], p.mano[i]), nombre).toBeCloseTo(LARGO.antebrazo, 4);
          expect(dist(p.cadera[i], p.rodilla[i]), nombre).toBeCloseTo(LARGO.muslo, 4);
          expect(dist(p.rodilla[i], p.tobillo[i]), nombre).toBeCloseTo(LARGO.tibia, 4);
        }
        expect(dist(p.pelvis, p.cuello), nombre).toBeCloseTo(LARGO.tronco, 3);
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
    for (const nombre of ['empuje-horizontal:maquina', 'extension-rodilla', 'curl-biceps:maquina', 'gemelos-sentado', 'aperturas']) {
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

  it('los marcos de los huesos son ortonormales y el lado apunta hacia fuera', () => {
    for (const [nombre, v] of Object.entries(todas)) {
      const p = pose3D(v, 0.5);
      const h = huesos(p);
      expect(h.A.length).toBe(24);
      expect(h.M.length).toBe(72);
      for (let k = 0; k < 8; k++) {
        const m = h.M.slice(k * 9, k * 9 + 9);
        const col = (j: number): V3 => [m[j * 3], m[j * 3 + 1], m[j * 3 + 2]];
        for (const j of [0, 1, 2]) expect(largo(col(j)), nombre).toBeCloseTo(1, 4);
        // Derecha (huesos 0, 1, 4, 5) hacia +derecha del tronco; izquierda al revés.
        const derecha: V3 = [h.torso[0], h.torso[1], h.torso[2]];
        const signo = [0, 1, 4, 5].includes(k) ? 1 : -1;
        expect(signo * (col(0)[0] * derecha[0] + col(0)[1] * derecha[1] + col(0)[2] * derecha[2]), `${nombre} hueso ${k}`).toBeGreaterThanOrEqual(-1e-6);
      }
    }
  });

  it('los músculos del shader coinciden con los de la figura', () => {
    expect(GRUPOS).toHaveLength(13);
    expect(bits(['pecho'])).toBe(1);
    expect(bits(['tibial', 'pecho'])).toBe((1 << 12) | 1);
    expect(FRAGMENTOS).toContain('float gd[15]');
    expect(FRAGMENTOS).toContain(`uniform vec4 uCapA[${MAX.capsulas}]`);
    expect(FRAGMENTOS).toContain(`uniform vec3 uCajaC[${MAX.cajas}]`);
    expect(FRAGMENTOS).toContain(`uniform vec4 uDiscoC[${MAX.discos}]`);
  });
});
