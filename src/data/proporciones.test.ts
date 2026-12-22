import { describe, expect, it } from 'vitest';
import { ESTIRAMIENTOS, TODAS } from '../screens/entreno/demostracion/variantes.ts';
import { cruz, equipo3D, largo, por, poseEn, punto, resta, unidad, type V3 } from '../screens/entreno/demostracion/mancu3d.ts';
import { matricesHuesos, munecas, poseReposo } from '../screens/entreno/demostracion/malla3d.ts';
import { VERTICES, cabecera, dentroCaja, dentroDisco, piel } from './piel.pruebas.ts';

const todas = Object.entries({ ...TODAS, ...ESTIRAMIENTOS });
/** Instantes de la repetición: inicio, ida, mitad (o vuelta, en los hechos a mano). */
const MOMENTOS = [0, 0.15, 0.3, 0.5];

describe('Mancu tiene siempre el mismo cuerpo', () => {
  it('ningún hueso se estira ni se encoge, en ningún movimiento', () => {
    const [min, max] = [new Array<number>(cabecera.huesos.length).fill(9), new Array<number>(cabecera.huesos.length).fill(0)];
    for (const [, v] of todas) {
      for (const u of MOMENTOS) {
        const M = matricesHuesos(poseEn(v, u), cabecera);
        cabecera.huesos.forEach((_, b) => {
          // Lo que escala cada eje de la malla: el hueso entero, a lo largo y a lo ancho.
          const escala = Math.hypot(...[0, 1, 2, 4, 5, 6, 8, 9, 10].map((k) => M[b * 16 + k])) / Math.sqrt(3);
          min[b] = Math.min(min[b], escala);
          max[b] = Math.max(max[b], escala);
        });
      }
    }
    cabecera.huesos.forEach((h, b) => {
      expect(max[b] - min[b], h.nombre).toBeLessThan(0.005);
      expect(Math.abs(max[b] - 1), h.nombre).toBeLessThan(0.04);
    });
  });

  it('la cintura y las costillas miden lo mismo muevas lo que muevas', () => {
    const { pelvis } = cabecera.juntas;
    const F = cabecera.huesos[0].marco;
    const cintas = [0.1, 0.18, 0.26].map((alto) => VERTICES.flatMap((v, i) => {
      const d = resta(v.p, pelvis);
      const pierna = v.huesos.some((b, k) => v.pesos[k] > 0 && b !== 0 && b !== 2 && b !== 4);
      return Math.abs(punto(d, F.slice(3, 6) as V3) - alto) < 0.02 && Math.abs(punto(d, F.slice(0, 3) as V3)) < 0.19 && !pierna && v.parte === 'tronco' ? [i] : [];
    }));
    const anchos = (p: ReturnType<typeof poseEn>) => {
      const X = piel(p);
      const arriba = unidad(resta(p.cuello, p.pelvis));
      const derecha = unidad(cruz(arriba, p.adelante));
      return cintas.map((c) => {
        const x = c.map((i) => punto(resta(X[i], p.pelvis), derecha));
        return Math.max(...x) - Math.min(...x);
      });
    };
    const reposo = anchos(poseReposo(cabecera));
    expect(Math.min(...reposo)).toBeGreaterThan(0.2);
    for (const [nombre, v] of todas) {
      for (const u of MOMENTOS) anchos(poseEn(v, u)).forEach((a, k) => expect(Math.abs(a / reposo[k] - 1), nombre).toBeLessThan(0.02));
    }
  });

  it('las rodillas nunca se doblan al revés', () => {
    for (const [nombre, v] of todas) {
      for (const u of MOMENTOS) {
        const p = poseEn(v, u);
        const derecha = unidad(cruz(unidad(resta(p.cuello, p.pelvis)), p.adelante));
        for (const i of [0, 1]) {
          const delante = cruz(unidad(resta(p.tobillo[i], p.cadera[i])), derecha);
          expect(punto(resta(p.rodilla[i], p.cadera[i]), delante), nombre).toBeGreaterThan(-0.005);
        }
      }
    }
  });
});

describe('Los aparatos', () => {
  it('el cuerpo se apoya en asientos, respaldos, bancos y rodillos sin atravesarlos', () => {
    // La espuma cede un par de centímetros; más es que el cuerpo está dentro.
    const CEDE = 0.022;
    for (const [nombre, v] of todas) {
      if (v.en3D) continue;
      for (let n = 0; n <= 4; n++) {
        const p = poseEn(v, n / 8);
        const eq = equipo3D(v, n / 4, p);
        if (!eq.cajas.length && !eq.discos.length) continue;
        let peor = { cuanto: 0, donde: '' };
        piel(p).forEach((q, i) => {
          const { parte } = VERTICES[i];
          if (parte.startsWith('antebrazo')) return; // las manos agarran
          const cuanto = Math.max(...eq.cajas.map((c) => dentroCaja(q, c)), ...eq.discos.map((c) => dentroDisco(q, c)));
          if (cuanto > peor.cuanto) peor = { cuanto, donde: parte };
        });
        expect(peor.cuanto, `${nombre}: ${peor.donde}`).toBeLessThan(CEDE);
      }
    }
  }, 20_000);

  it('sentado o tumbado, el cuerpo toca el asiento (no flota)', () => {
    const apoyos: [string, number][] = [
      ['empuje-horizontal', 0], ['empuje-horizontal:maquina', 0], ['empuje-horizontal:maquina', 1], ['empuje-inclinado', 0],
      ['aperturas:maquina', 0], ['tiron-vertical', 0], ['tiron-horizontal:polea', 0], ['tiron-horizontal:maquina', 0], ['tiron-horizontal:maquina', 1],
      ['sentadilla:maquina', 0], ['extension-rodilla', 0], ['extension-rodilla', 1], ['bisagra:corporal', 0], ['flexion-rodilla', 0],
      ['empuje-cadera', 0], ['abduccion', 0], ['gemelos-sentado', 0], ['sentadilla-bulgara', 0], ['curl-predicador', 0],
    ];
    for (const [nombre, k] of apoyos) {
      const v = TODAS[nombre];
      const p = poseEn(v, 0);
      const caja = equipo3D(v, 0, p).cajas[k];
      expect(Math.max(...piel(p).map((q) => dentroCaja(q, caja))), `${nombre} ${k}`).toBeGreaterThan(-0.01);
    }
  });

  it('no cambian la altura de Mancu: tronco, muslo y pierna suman siempre lo mismo', () => {
    const base = poseEn(TODAS['curl-biceps'], 0);
    const total = (p: typeof base) => largo(resta(p.cuello, p.pelvis)) + largo(resta(p.rodilla[0], p.cadera[0])) + largo(resta(p.tobillo[0], p.rodilla[0]));
    for (const [nombre, v] of todas) expect(total(poseEn(v, 0.3)), nombre).toBeCloseTo(total(base), 3);
  });
});

describe('Los agarres', () => {
  /** A cuánto queda un punto del mango más cercano que va en la dirección `eje` (o del canto de un disco). */
  const alMango = (m: V3, eje: V3, eq: ReturnType<typeof equipo3D>) => {
    const barras = eq.capsulas.filter((c) => c.r > 0.011 && Math.abs(punto(unidad(resta(c.b, c.a)), eje)) > 0.98).map((c) => {
      const [ba, pa] = [resta(c.b, c.a), resta(m, c.a)];
      return largo(resta(pa, por(ba, Math.min(1, Math.max(0, punto(pa, ba) / punto(ba, ba))))));
    });
    return Math.min(...barras, ...eq.discos.map((c) => largo(resta(m, c.c)) - c.r));
  };

  it('el puño cierra justo sobre la barra o el mango, y la muñeca no se rompe', () => {
    let manos = 0;
    for (const [nombre, v] of todas) {
      if (v.en3D) continue;
      let antes: Float32Array | null = null;
      for (let n = 0; n <= 20; n++) {
        const p = poseEn(v, n / 40);
        const eq = equipo3D(v, n / 20, p);
        const W = munecas(p, cabecera);
        for (const i of [0, 1]) {
          if ((p.agarre?.[i] ?? 0) < 1) continue;
          manos++;
          expect(alMango(p.mano[i], unidad(cruz(p.plana![i]!, p.palma![i]!)), eq), nombre).toBeLessThan(0.012);
          expect(largo([...W.slice(2 + i * 3, 5 + i * 3)] as V3), nombre).toBeLessThan(1); // menos de 57°
          if (antes) expect(Math.abs(W[i] - antes[i]), nombre).toBeLessThan(0.6); // sin saltos al girar el antebrazo
        }
        antes = W;
      }
    }
    expect(manos).toBeGreaterThan(1500);
  });
});
