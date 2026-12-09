import { describe, expect, it } from 'vitest';
import { EJERCICIOS } from './ejercicios.ts';
import { enlaceVideos, tecnicaDe } from './tecnica.ts';
import { fase, formas, type Variante } from '../screens/entreno/demostracion/figura.ts';
import { ESTIRAMIENTOS, TODAS, varianteDe } from '../screens/entreno/demostracion/variantes.ts';

describe('técnica de los ejercicios', () => {
  it('cada ejercicio tiene animación, pasos y errores', () => {
    for (const e of EJERCICIOS) {
      expect(varianteDe(e.id), e.id).toBeTruthy();
      const t = tecnicaDe(e.id);
      expect(t, e.id).toBeTruthy();
      expect(t!.pasos.length, e.id).toBeGreaterThanOrEqual(3);
      expect(t!.errores.length, e.id).toBeGreaterThanOrEqual(3);
    }
  });

  it('los ejercicios propios no tienen ficha pero no fallan', () => {
    expect(tecnicaDe('mi-ejercicio')).toBeUndefined();
    expect(varianteDe('mi-ejercicio')).toBeNull();
  });

  it('no habla de comida, calorías ni peso corporal', () => {
    const texto = EJERCICIOS.flatMap((e) => [...tecnicaDe(e.id)!.pasos, ...tecnicaDe(e.id)!.errores]).join(' ').toLowerCase();
    for (const palabra of ['calor', 'kcal', 'dieta', 'quemar', 'grasa', 'adelgaz', 'prote', 'perder peso']) {
      expect(texto).not.toContain(palabra);
    }
  });

  it('el enlace de vídeos busca el nombre en YouTube', () => {
    expect(enlaceVideos('Plancha (segundos en reps)')).toBe('https://www.youtube.com/results?search_query=Plancha%20t%C3%A9cnica');
    expect(enlaceVideos('Press de pecho (máquina)')).toContain(encodeURIComponent('Press de pecho máquina técnica'));
  });
});

describe('animaciones', () => {
  it('todas las formas tienen números finitos en cualquier fase', () => {
    for (const [nombre, v] of Object.entries(TODAS)) {
      for (const u of [0, 0.13, 0.25, 0.5, 0.77, 0.99]) {
        for (const f of formas(v, fase(u))) {
          const nums = f.t === 'linea' ? [...f.a, ...f.b, f.w] : f.t === 'circulo' ? [...f.p, f.r] : f.t === 'poli' ? f.p.flat() : [f.x, f.y, f.w, f.h];
          for (const x of nums) expect(Number.isFinite(x), nombre).toBe(true);
        }
      }
    }
  });

  it('a ritmo de persona: esfuerzo rápido, bajada controlada; las planchas respiran', () => {
    const subida = (v: Variante) => {
      // Tiempo (en fracción de repetición) hasta llegar casi a b, y de vuelta casi a a.
      let ida = 0;
      let vuelta = 0;
      for (let u = 0; u < 1; u += 0.001) {
        const f = fase(u, v);
        if (u < 0.5 && f > 0.05 && f < 0.95) ida += 0.001;
        if (u >= 0.5 && f > 0.05 && f < 0.95) vuelta += 0.001;
      }
      return { ida, vuelta };
    };
    const curl = { ...TODAS['curl-biceps:mancuerna'], esfuerzo: 'ida' } as Variante;
    const r = subida(curl);
    expect(r.ida).toBeLessThan(r.vuelta);
    const rueda = subida(TODAS['rueda']);
    expect(rueda.vuelta).toBeLessThan(rueda.ida);
    for (const v of Object.values({ ...TODAS, ...ESTIRAMIENTOS })) {
      expect(fase(0, v)).toBeCloseTo(0, 6);
      expect(fase(0.5, v)).toBeCloseTo(1, 6);
      for (let u = 0; u < 1; u += 0.05) {
        const f = fase(u, v);
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThanOrEqual(1);
      }
    }
  });

  it('la fase va y vuelve con pausa en los extremos', () => {
    expect(fase(0)).toBe(0);
    expect(fase(0.5)).toBe(1);
    expect(fase(0.02)).toBe(0);
    expect(fase(0.25)).toBeGreaterThan(0.3);
    expect(fase(0.25)).toBeLessThan(0.7);
  });
});
