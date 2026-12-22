import { describe, expect, it } from 'vitest';
import { asentado, debeCerrar, goma, pasoMuelle, velocidad, type EstadoMuelle } from './muelle.ts';

const correr = (e: EstadoMuelle, objetivo: number, s: number, dt = 1 / 60, rebote = 0) => {
  const xs = [e.x];
  for (let t = 0; t < s; t += dt) xs.push((e = pasoMuelle(e, objetivo, dt, 0.34, rebote)).x);
  return { e, xs };
};

describe('muelle', () => {
  it('se asienta en su sitio en medio segundo y sin pasarse si no rebota', () => {
    const { e, xs } = correr({ x: 200, v: 0 }, 0, 0.5);
    expect(asentado(e, 0)).toBe(true);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-0.5);
  });
  it('hereda la velocidad del dedo: sigue en su dirección antes de volver', () => {
    const { xs } = correr({ x: 100, v: 1500 }, 0, 0.6);
    expect(xs[1]).toBeGreaterThan(100);
    expect(Math.abs(xs[xs.length - 1])).toBeLessThan(1);
  });
  it('no explota si se pierden fotogramas', () => {
    const { xs } = correr({ x: 300, v: 0 }, 0, 1, 0.032, 0.12);
    expect(Math.max(...xs.map(Math.abs))).toBeLessThanOrEqual(300);
  });
});

describe('gestos', () => {
  it('la goma resiste cada vez más y tiene tope', () => {
    expect(goma(0)).toBe(0);
    expect(goma(50)).toBeLessThan(50);
    expect(goma(100) - goma(50)).toBeLessThan(goma(50));
    expect(goma(10_000)).toBeLessThan(90);
  });
  it('mide la velocidad solo con las últimas muestras', () => {
    expect(velocidad([])).toBe(0);
    expect(velocidad([{ t: 0, y: 5 }])).toBe(0);
    expect(velocidad([{ t: 0, y: 0 }, { t: 500, y: 0 }, { t: 550, y: 50 }])).toBe(1);
  });
  it('cierra por distancia o por rapidez, nunca si el dedo vuelve hacia arriba', () => {
    expect(debeCerrar(50, 600, 0)).toBe(false);
    expect(debeCerrar(50, 600, 0.8)).toBe(true);
    expect(debeCerrar(300, 600, 0)).toBe(true);
    expect(debeCerrar(300, 600, -0.5)).toBe(false);
  });
});
