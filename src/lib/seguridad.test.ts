import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RUTINAS_INICIALES } from '../data/ejercicios.ts';
import { leerArchivoCopia, mensajeErrorImportar } from '../screens/menu/copia.ts';
import { estadoInicial } from './estado.ts';
import {
  DOMINIOS_FOTOS,
  ErrorCopia,
  LIMITES_DATOS,
  TAMANO_MAXIMO_COPIA,
  fotoPermitida,
  leerCopia,
  politicaCSP,
  sanearEstado,
} from './seguridad.ts';

const sesionValida = {
  id: 's1',
  nombre: 'Empuje',
  rutinaId: 'empuje',
  inicio: 1_700_000_000_000,
  fin: 1_700_003_600_000,
  ejercicios: [{ id: 'press-banca', series: [{ kg: 60, reps: 8, hecha: true, record: true }, { kg: null, reps: null, hecha: false }] }],
};

describe('sanearEstado', () => {
  it('conserva un estado válido tal cual', () => {
    const e = { ...estadoInicial(), historial: [sesionValida], sesion: sesionValida, marcados: { arroz: true }, elecciones: { 'dia/arroz': 2 } };
    expect(sanearEstado(JSON.parse(JSON.stringify(e)))).toEqual(JSON.parse(JSON.stringify(e)));
  });

  it('devuelve {} con entradas que no son objetos', () => {
    for (const x of [null, undefined, 1, 'texto', [], [1, 2], true, () => {}, new Date()]) expect(sanearEstado(x)).toEqual({});
  });

  it('no permite prototype pollution', () => {
    const malicioso = JSON.parse(
      '{"__proto__":{"contaminado":1},"constructor":{"prototype":{"contaminado":1}},"version":1,' +
        '"marcados":{"__proto__":{"contaminado":true},"constructor":true,"prototype":true,"pan":true},' +
        '"elecciones":{"__proto__":1,"constructor":2},' +
        '"perfil":{"__proto__":{"estilo":"vegetariana"},"evitar":["__proto__","constructor","gambas"]},' +
        '"historial":[{"__proto__":{"id":"x","inicio":1},"ejercicios":[]}]}',
    );
    const r = sanearEstado(malicioso);
    expect(({} as Record<string, unknown>).contaminado).toBeUndefined();
    expect(Object.getPrototypeOf(r)).toBe(Object.prototype);
    expect(Object.hasOwn(r, '__proto__')).toBe(false);
    expect(Object.keys(r.marcados!)).toEqual(['pan']);
    expect(Object.getPrototypeOf(r.marcados)).toBe(Object.prototype);
    expect(r.elecciones).toEqual({});
    expect(r.perfil!.estilo).toBe('omnivora');
    expect(r.perfil!.evitar).toEqual(['gambas']);
    // La sesión solo tenía id/inicio a través del prototipo: no es válida.
    expect(r.historial).toEqual([]);
  });

  it('descarta números no finitos y acota rangos', () => {
    const r = sanearEstado({
      descansoTotal: 1e9,
      descansoFin: Number.POSITIVE_INFINITY,
      elecciones: { a: Number.NaN, b: -5, c: 2.6, d: '3' },
      historial: [
        { ...sesionValida, inicio: Number.NaN },
        { ...sesionValida, inicio: 1e20 },
        { ...sesionValida, id: 's2', fin: 1, ejercicios: [{ id: 'x', series: [{ kg: 1e9, reps: -3, hecha: 'sí' }, { kg: Number.NaN, reps: 4.4, hecha: true }] }] },
      ],
      rutinas: [{ id: 'r', nombre: 'R', ejercicios: [{ id: 'a', series: 99, reps: 0.2 }, { id: 'b', series: Number.NaN, reps: 5 }] }],
      perfil: { raciones: Number.POSITIVE_INFINITY, comidasDia: 5 },
    });
    expect(r.descansoTotal).toBe(3600);
    expect(r.descansoFin).toBeUndefined();
    expect(r.elecciones).toEqual({ b: 0, c: 3 });
    expect(r.historial).toHaveLength(1);
    const s = r.historial![0];
    expect(s.fin).toBeUndefined(); // fin anterior al inicio
    expect(s.ejercicios[0].series).toEqual([
      { kg: 2000, reps: 0, hecha: false },
      { kg: null, reps: 4, hecha: true },
    ]);
    expect(r.rutinas).toEqual([{ id: 'r', nombre: 'R', ejercicios: [{ id: 'a', series: 10, reps: 1 }] }]);
    expect(r.perfil).toMatchObject({ raciones: 1, comidasDia: 4 });
  });

  it('limita la longitud de cadenas y listas', () => {
    const largo = 'x'.repeat(100_000);
    const r = sanearEstado({
      perfil: { nombre: largo, evitar: Array.from({ length: 10_000 }, (_, i) => `i${i}`) },
      extras: Array.from({ length: 10_000 }, (_, i) => ({ id: `e${i}`, nombre: largo })),
      marcados: Object.fromEntries(Array.from({ length: 20_000 }, (_, i) => [`k${i}`, true])),
      historial: Array.from({ length: LIMITES_DATOS.historial + 50 }, (_, i) => ({ ...sesionValida, id: `s${i}`, nombre: largo })),
      cadena: largo,
      rutinas: [{ id: largo, nombre: 'a', ejercicios: [] }],
    });
    expect(r.perfil!.nombre!.length).toBe(40);
    expect(r.perfil!.evitar.length).toBe(LIMITES_DATOS.evitar);
    expect(r.extras).toHaveLength(LIMITES_DATOS.extras);
    expect(r.extras![0].nombre.length).toBe(LIMITES_DATOS.nombre);
    expect(Object.keys(r.marcados!)).toHaveLength(LIMITES_DATOS.claves);
    expect(r.historial).toHaveLength(LIMITES_DATOS.historial);
    expect(r.historial![0].nombre.length).toBe(LIMITES_DATOS.nombre);
    expect(r.cadena!.length).toBe(LIMITES_DATOS.id);
  });

  it('quita caracteres de control y de dirección de texto', () => {
    const r = sanearEstado({ extras: [{ id: 'a', nombre: 'Pan\u0000 de\u202e molde\u0007' }, { id: 'b', nombre: '\u0001\u0002' }] });
    expect(r.extras).toEqual([{ id: 'a', nombre: 'Pan de molde' }]);
  });

  it('rechaza tipos incorrectos campo a campo', () => {
    const r = sanearEstado({
      version: 2,
      perfilConfigurado: 'true',
      semana: ['a', 'b'],
      plan: [{}, {}, {}],
      tema: 'rosa',
      sesion: 'no',
      rutinas: 'muchas',
      cadenasActivas: [1, 'dia', { id: 'lidl' }],
    });
    expect(r).toEqual({ cadenasActivas: ['dia'] });
  });

  it('valida el plan y la semana', () => {
    const plan = Array.from({ length: 7 }, () => ({ desayuno: 'tostadas', cena: 42, extra: 'x', __proto__: 'y' }));
    const r = sanearEstado({ plan, semana: ['empuje', null, 7, null, 'pierna', null, null] });
    expect(r.plan![0]).toEqual({ desayuno: 'tostadas' });
    expect(r.semana).toEqual(['empuje', null, null, null, 'pierna', null, null]);
  });

  it('descarta campos desconocidos (p. ej. datos corporales de versiones antiguas)', () => {
    const r = sanearEstado({ version: 1, peso: 80, altura: 180, objetivo: 'x', perfil: { estilo: 'mediterranea', peso: 80, kcal: 2000 } });
    expect(r).toEqual({ version: 1, perfil: { estilo: 'mediterranea', comidasDia: 4, raciones: 1, evitar: [] } });
  });

  it('acepta las rutinas iniciales y el estado inicial completo', () => {
    const inicial = JSON.parse(JSON.stringify(estadoInicial()));
    expect(sanearEstado(inicial)).toEqual(inicial);
    expect(sanearEstado({ rutinas: RUTINAS_INICIALES }).rutinas).toEqual(RUTINAS_INICIALES);
  });
});

describe('leerCopia', () => {
  it('acepta una copia exportada', () => {
    const texto = JSON.stringify(estadoInicial(), null, 2);
    expect(leerCopia(texto)).toEqual(JSON.parse(texto));
  });

  it('rechaza JSON no válido con SyntaxError', () => {
    expect(() => leerCopia('{no es json')).toThrow(SyntaxError);
  });

  it('rechaza lo que no es una copia de esta app', () => {
    for (const t of ['[]', 'null', '1', '{"version":2,"historial":[]}', '{"version":1}', '{"version":1,"historial":{}}']) {
      expect(() => leerCopia(t)).toThrow(ErrorCopia);
    }
  });

  it('rechaza copias demasiado grandes antes de leerlas', () => {
    const grande = '{"version":1,"historial":[],"x":"' + 'a'.repeat(TAMANO_MAXIMO_COPIA) + '"}';
    const e = (() => {
      try {
        leerCopia(grande);
      } catch (err) {
        return err;
      }
    })();
    expect(e).toBeInstanceOf(ErrorCopia);
    expect((e as ErrorCopia).motivo).toBe('grande');
    // Caracteres multibyte: cuenta bytes, no caracteres.
    const multibyte = '{"version":1,"historial":[],"x":"' + 'ñ'.repeat(TAMANO_MAXIMO_COPIA / 2 + 10) + '"}';
    expect(() => leerCopia(multibyte)).toThrow(ErrorCopia);
  });

  it('el __proto__ del JSON no cambia el prototipo del resultado', () => {
    const d = leerCopia('{"version":1,"historial":[],"__proto__":{"admin":true}}');
    expect((d as Record<string, unknown>).admin).toBeUndefined();
    expect(({} as Record<string, unknown>).admin).toBeUndefined();
  });
});

describe('archivo de copia (copia.ts)', () => {
  const archivo = (texto: string, size = texto.length) => ({ size, text: async () => texto });

  it('no lee archivos enormes ni vacíos', async () => {
    let leido = false;
    const enorme = { size: TAMANO_MAXIMO_COPIA + 1, text: async () => ((leido = true), '') };
    await expect(leerArchivoCopia(enorme)).rejects.toBeInstanceOf(ErrorCopia);
    expect(leido).toBe(false);
    await expect(leerArchivoCopia(archivo(''))).rejects.toBeInstanceOf(ErrorCopia);
  });

  it('valida el contenido y da mensajes claros', async () => {
    await expect(leerArchivoCopia(archivo('{"version":1,"historial":[]}'))).resolves.toBe('{"version":1,"historial":[]}');
    const err = await leerArchivoCopia(archivo('<html>')).catch((e) => e);
    expect(mensajeErrorImportar(err)).toMatch(/no se puede leer como JSON/);
    const otra = await leerArchivoCopia(archivo('{"foo":1}')).catch((e) => e);
    expect(mensajeErrorImportar(otra)).toMatch(/no es una copia de esta app/);
    expect(mensajeErrorImportar(new ErrorCopia('grande'))).toMatch(/demasiado grande/);
  });
});

describe('fotos y CSP', () => {
  it('fotoPermitida solo acepta https de las tiendas', () => {
    expect(fotoPermitida('https://prod-mercadona.imgix.net/images/a.jpg?fit=crop')).toBe(true);
    expect(fotoPermitida('http://prod-mercadona.imgix.net/a.jpg')).toBe(false);
    expect(fotoPermitida('https://evil.example/a.jpg')).toBe(false);
    expect(fotoPermitida('https://prod-mercadona.imgix.net.evil.example/a.jpg')).toBe(false);
    expect(fotoPermitida('https://user:pw@www.dia.es/a.jpg')).toBe(false);
    expect(fotoPermitida('javascript:alert(1)')).toBe(false);
    expect(fotoPermitida('data:image/svg+xml,<svg/>')).toBe(false);
    expect(fotoPermitida('no es url')).toBe(false);
    expect(fotoPermitida(null)).toBe(false);
  });

  it('la CSP es estricta y no permite inline ni eval', () => {
    const csp = politicaCSP();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self';");
    expect(csp).toContain("style-src 'self';");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("form-action 'none'");
    expect(csp).not.toMatch(/unsafe-|\*|https:(?!\/\/)/);
    expect(csp).not.toContain('frame-ancestors');
    expect(csp).toContain("require-trusted-types-for 'script'; trusted-types sw;");
    expect(politicaCSP({ cabecera: true })).toContain("frame-ancestors 'none'");
    for (const d of DOMINIOS_FOTOS) expect(csp).toContain(`https://${d}`);
  });

  it('public/_headers lleva la misma CSP que la meta de index.html', () => {
    const headers = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8');
    const linea = headers.split('\n').find((l) => l.trim().startsWith('Content-Security-Policy:'));
    expect(linea?.trim()).toBe(`Content-Security-Policy: ${politicaCSP({ cabecera: true })}`);
    expect(headers).toMatch(/Referrer-Policy: no-referrer\n/);
  });
});
