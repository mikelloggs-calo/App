import { describe, expect, it } from 'vitest';
import { MOVIMIENTOS_3D } from '../screens/entreno/demostracion/calentamiento3d.ts';
import { largo, resta, type Pose3D, type V3 } from '../screens/entreno/demostracion/mancu3d.ts';

const N = 240;
const dist = (a: V3, b: V3) => largo(resta(a, b));
const ciclo = (id: string) => Array.from({ length: N + 1 }, (_, n) => MOVIMIENTOS_3D[id].pose(n / N));
const puntos = (p: Pose3D) => [p.pelvis, p.cuello, ...p.hombro, ...p.codo, ...p.mano, ...p.cadera, ...p.rodilla, ...p.tobillo];
/** Lo que se mueve un punto en todo el ciclo. */
const recorrido = (ps: Pose3D[], f: (p: Pose3D) => V3) => Math.max(...ps.map((p) => dist(f(p), f(ps[0]))));

describe('movimientos del calentamiento', () => {
  it('el ciclo se cierra y nada da tirones', () => {
    for (const [id, m] of Object.entries(MOVIMIENTOS_3D)) {
      const ps = ciclo(id).map(puntos);
      ps[0].forEach((q, i) => expect(dist(q, ps[N][i]), id).toBeLessThan(1e-6));
      const dt = m.ritmo / N;
      for (let n = 1; n < N; n++) {
        ps[n].forEach((q, i) => {
          // Más de 5 m/s no lo hace nadie calentando; y la velocidad no cambia de golpe.
          expect(dist(q, ps[n - 1][i]) / dt, `${id} ${n}`).toBeLessThan(5);
          const cambio = largo(resta(resta(ps[n + 1][i], q), resta(q, ps[n - 1][i]))) / dt;
          expect(cambio, `${id} ${n} punto ${i}`).toBeLessThan(0.8);
        });
      }
    }
  });

  it('lo que está apoyado o agarrado no se mueve', () => {
    const manos = ['gato-camello', 'rodilla-pared', 'puente-sin-peso', 'balanceo-lateral'];
    for (const id of manos) for (const i of [0, 1]) expect(recorrido(ciclo(id), (p) => p.mano[i]), id).toBeLessThan(0.003);
    expect(recorrido(ciclo('balanceo-pierna'), (p) => p.mano[0])).toBeLessThan(0.003);
    for (const id of ['brazos-cruzados', 'pasar-palo', 'gato-camello', 'sentadilla-sin-peso', 'bisagra-sin-peso', 'puente-sin-peso']) {
      for (const i of [0, 1]) expect(recorrido(ciclo(id), (p) => p.tobillo[i]), id).toBeLessThan(0.003);
    }
    expect(recorrido(ciclo('balanceo-pierna'), (p) => p.tobillo[0])).toBeLessThan(0.003);
    expect(recorrido(ciclo('balanceo-lateral'), (p) => p.tobillo[1])).toBeLessThan(0.003);
    expect(recorrido(ciclo('rodilla-pared'), (p) => p.tobillo[1])).toBeLessThan(0.003);
  });

  it('a cuatro patas, las rodillas en el suelo; y las rodillas nunca se doblan al revés', () => {
    for (const p of ciclo('gato-camello')) for (const r of p.rodilla) expect(r[1]).toBeCloseTo(0.05, 2);
    for (const id of ['balanceo-pierna', 'sentadilla-sin-peso', 'bisagra-sin-peso', 'rodilla-pared']) {
      for (const p of ciclo(id)) {
        for (const i of [0, 1]) {
          // La rodilla queda por delante de la línea cadera-tobillo.
          const f = (p.cadera[i][1] - p.rodilla[i][1]) / (p.cadera[i][1] - p.tobillo[i][1]);
          expect(p.rodilla[i][2] - (p.cadera[i][2] + (p.tobillo[i][2] - p.cadera[i][2]) * f), id).toBeGreaterThan(-0.005);
        }
      }
    }
  });

  it('el palo se agarra con la misma separación y pasa por detrás de la cabeza', () => {
    const ps = ciclo('pasar-palo');
    const ancho = dist(ps[0].mano[0], ps[0].mano[1]);
    for (const p of ps) {
      expect(Math.abs(dist(p.mano[0], p.mano[1]) - ancho)).toBeLessThan(0.09);
      expect(p.mano[0][1]).toBeCloseTo(p.mano[1][1], 6);
    }
    expect(Math.min(...ps.map((p) => p.mano[0][2] - p.cuello[2]))).toBeLessThan(-0.05);
  });

  it('bicho muerto alarga un brazo y la pierna contraria, y cambia de lado', () => {
    const { pose } = MOVIMIENTOS_3D['bicho-muerto'];
    const [a, b] = [pose(0.25), pose(0.75)];
    for (const [p, i] of [[a, 0], [b, 1]] as const) {
      expect(p.mano[i][1]).toBeLessThan(p.mano[1 - i][1] - 0.2);
      expect(p.tobillo[1 - i][1]).toBeLessThan(p.tobillo[i][1] - 0.15);
    }
  });
});
