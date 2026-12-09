import { describe, expect, it } from 'vitest';
import { EJERCICIOS } from './ejercicios.ts';
import { enlaceVideos, tecnicaDe } from './tecnica.ts';
import { fase, formas } from '../screens/entreno/demostracion/figura.ts';
import { TODAS, varianteDe } from '../screens/entreno/demostracion/variantes.ts';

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

  it('la fase va y vuelve con pausa en los extremos', () => {
    expect(fase(0)).toBe(0);
    expect(fase(0.5)).toBe(1);
    expect(fase(0.02)).toBe(0);
    expect(fase(0.25)).toBeGreaterThan(0.3);
    expect(fase(0.25)).toBeLessThan(0.7);
  });
});
