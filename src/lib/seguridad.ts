// Seguridad de los datos locales y política de contenido (CSP).
//
// - `leerCopia` y `sanearEstado` validan lo que viene de fuera (copia de seguridad importada)
//   o de un almacenamiento que puede estar corrupto (localStorage). Funcionan como lista
//   blanca: solo se copian los campos conocidos, con tipos, rangos y longitudes acotados; el
//   resto se descarta. Así no pueden colarse claves como `__proto__` o `constructor`, números
//   infinitos ni listas gigantes que bloqueen la app.
// - `politicaCSP` es la única fuente de la Content Security Policy: vite.config.ts la inyecta
//   en index.html al construir, y public/_headers lleva la misma (una prueba lo comprueba).
//
// Si añades un campo a Estado, Sesion, Serie, Rutina o Extra, TypeScript dará error aquí
// (tipo `Campos<T>`) hasta que lo valides: un campo que no esté aquí se perdería al importar.
import type { Rutina } from '../data/ejercicios.ts';
import type { EjercicioSesion, Serie, Sesion } from './entreno.ts';
import type { Estado, Extra, Tema } from './estado.ts';
import { normalizarPerfil, type Perfil } from './nutricion.ts';
import type { PlanSemana } from './plan.ts';

/** Tamaño máximo de una copia de seguridad (bytes). Años de entrenos ocupan bastante menos. */
export const TAMANO_MAXIMO_COPIA = 15 * 1024 * 1024;

/** Límites de longitud de cadenas y listas. Holgados para un uso real de muchos años. */
export const LIMITES_DATOS = {
  id: 100,
  nombre: 120,
  historial: 10_000,
  rutinas: 200,
  ejerciciosPorRutina: 60,
  ejerciciosPorSesion: 60,
  seriesPorEjercicio: 60,
  extras: 500,
  claves: 5_000,
  evitar: 300,
  cadenas: 20,
  dias: 7,
  sugerenciasOcultas: 500,
} as const;

/** Momentos del plan de comidas (src/data/recetas.ts). Copiados para no cargar las recetas aquí. */
const MOMENTOS = new Set(['desayuno', 'comida', 'merienda', 'cena']);
/** 1 de enero de 2100: ninguna fecha válida de la app es posterior. */
const FECHA_MAX = 4_102_444_800_000;
const CLAVES_PELIGROSAS = new Set(['__proto__', 'constructor', 'prototype']);
// Caracteres de control (salvo tabulador y saltos de línea) y marcas de dirección de texto,
// que podrían desordenar cómo se ve un nombre.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g;

/** Todas las claves de T (también las opcionales), para que no se olvide validar ninguna. */
type Campos<T> = { [K in keyof Required<T>]: T[K] | undefined };

type Objeto = Record<string, unknown>;

function esObjeto(x: unknown): x is Objeto {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return false;
  const proto = Object.getPrototypeOf(x);
  return proto === Object.prototype || proto === null;
}

/** Lee una propiedad propia (nunca heredada del prototipo). */
function propia(o: Objeto, clave: string): unknown {
  return Object.hasOwn(o, clave) ? o[clave] : undefined;
}

/** Quita las claves con valor undefined (campos no válidos o ausentes). */
function compactar<T extends object>(o: Campos<T> | Objeto): Partial<T> {
  const r: Objeto = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) r[k] = v;
  return r as Partial<T>;
}

export function texto(x: unknown, max: number = LIMITES_DATOS.nombre): string | undefined {
  if (typeof x !== 'string') return undefined;
  const limpio = x.replace(CONTROL, '').trim();
  return limpio ? limpio.slice(0, max) : undefined;
}

const id = (x: unknown) => {
  const t = texto(x, LIMITES_DATOS.id);
  return t && !CLAVES_PELIGROSAS.has(t) ? t : undefined;
};

/** Número finito dentro de [min, max] (si se pide, redondeado a entero). */
export function numero(x: unknown, min: number, max: number, entero = false): number | undefined {
  if (typeof x !== 'number' || !Number.isFinite(x)) return undefined;
  const n = entero ? Math.round(x) : x;
  return Math.min(max, Math.max(min, n));
}

const fecha = (x: unknown) => {
  const n = numero(x, 0, FECHA_MAX, true);
  return n && n > 0 && x === n ? n : undefined;
};

const booleano = (x: unknown) => (typeof x === 'boolean' ? x : undefined);

/** Lista acotada: aplica `f` a cada elemento y descarta los que no son válidos. */
function lista<T>(x: unknown, max: number, f: (v: unknown) => T | undefined): T[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const r: T[] = [];
  for (const v of x.slice(0, max)) {
    const s = f(v);
    if (s !== undefined) r.push(s);
  }
  return r;
}

/** Diccionario acotado con claves seguras. */
function diccionario<T>(x: unknown, f: (v: unknown) => T | undefined): Record<string, T> | undefined {
  if (!esObjeto(x)) return undefined;
  const r: Record<string, T> = {};
  let n = 0;
  for (const clave of Object.keys(x)) {
    if (n >= LIMITES_DATOS.claves) break;
    if (clave.length > 2 * LIMITES_DATOS.id + 1 || CLAVES_PELIGROSAS.has(clave)) continue;
    const v = f(x[clave]);
    if (v === undefined) continue;
    r[clave] = v;
    n++;
  }
  return r;
}

function serie(x: unknown): Serie | undefined {
  if (!esObjeto(x)) return undefined;
  const kg = propia(x, 'kg');
  const reps = propia(x, 'reps');
  const s: Campos<Serie> = {
    // Peso negativo: ejercicios asistidos. null: aún sin rellenar.
    kg: kg === null ? null : numero(kg, -500, 2000) ?? null,
    reps: reps === null ? null : numero(reps, 0, 1000, true) ?? null,
    hecha: booleano(propia(x, 'hecha')) ?? false,
    record: booleano(propia(x, 'record')),
  };
  return compactar<Serie>(s) as Serie;
}

function ejercicioSesion(x: unknown): EjercicioSesion | undefined {
  if (!esObjeto(x)) return undefined;
  const e: Campos<EjercicioSesion> = {
    id: id(propia(x, 'id')),
    series: lista(propia(x, 'series'), LIMITES_DATOS.seriesPorEjercicio, serie),
  };
  return e.id && e.series ? (e as EjercicioSesion) : undefined;
}

function sesion(x: unknown): Sesion | undefined {
  if (!esObjeto(x)) return undefined;
  const rutinaId = propia(x, 'rutinaId');
  const inicio = fecha(propia(x, 'inicio'));
  const fin = fecha(propia(x, 'fin'));
  const s: Campos<Sesion> = {
    id: id(propia(x, 'id')),
    nombre: texto(propia(x, 'nombre')) ?? 'Entreno',
    rutinaId: rutinaId === null ? null : id(rutinaId) ?? null,
    inicio,
    fin: fin !== undefined && inicio !== undefined && fin >= inicio ? fin : undefined,
    ejercicios: lista(propia(x, 'ejercicios'), LIMITES_DATOS.ejerciciosPorSesion, ejercicioSesion),
  };
  if (!s.id || !s.inicio || !s.ejercicios) return undefined;
  return compactar<Sesion>(s) as Sesion;
}

function rutina(x: unknown): Rutina | undefined {
  if (!esObjeto(x)) return undefined;
  const r: Campos<Rutina> = {
    id: id(propia(x, 'id')),
    nombre: texto(propia(x, 'nombre')) ?? 'Rutina',
    ejercicios: lista(propia(x, 'ejercicios'), LIMITES_DATOS.ejerciciosPorRutina, (e) => {
      if (!esObjeto(e)) return undefined;
      const ej = id(propia(e, 'id'));
      // Rangos de LIMITES (src/lib/entreno.ts): series 1–10 y repeticiones 1–50.
      const series = numero(propia(e, 'series'), 1, 10, true);
      const reps = numero(propia(e, 'reps'), 1, 50, true);
      return ej && series && reps ? { id: ej, series, reps } : undefined;
    }),
  };
  return r.id && r.ejercicios ? (r as Rutina) : undefined;
}

function extra(x: unknown): Extra | undefined {
  if (!esObjeto(x)) return undefined;
  const e: Campos<Extra> = { id: id(propia(x, 'id')), nombre: texto(propia(x, 'nombre')) };
  return e.id && e.nombre ? (e as Extra) : undefined;
}

function perfil(x: unknown): Perfil | undefined {
  if (!esObjeto(x)) return undefined;
  // normalizarPerfil ya corrige tipos y rangos; aquí se acota antes lo que puede ser enorme.
  const evitar = lista(propia(x, 'evitar'), LIMITES_DATOS.evitar, id);
  return normalizarPerfil({
    estilo: propia(x, 'estilo'),
    comidasDia: propia(x, 'comidasDia'),
    raciones: propia(x, 'raciones'),
    nombre: texto(propia(x, 'nombre'), 40),
    evitar: evitar ?? [],
  });
}

function plan(x: unknown): PlanSemana | undefined {
  if (!Array.isArray(x) || x.length !== LIMITES_DATOS.dias) return undefined;
  const dias: PlanSemana = [];
  for (const dia of x) {
    if (!esObjeto(dia)) return undefined;
    const d: PlanSemana[number] = {};
    for (const m of MOMENTOS) {
      const receta = id(propia(dia, m));
      if (receta) d[m as keyof typeof d] = receta;
    }
    dias.push(d);
  }
  return dias;
}

function semana(x: unknown): (string | null)[] | undefined {
  if (!Array.isArray(x) || x.length !== LIMITES_DATOS.dias) return undefined;
  return x.map((d) => (d === null ? null : id(d) ?? null));
}

function tema(x: unknown): Tema | undefined {
  return x === 'sistema' || x === 'claro' || x === 'oscuro' ? x : undefined;
}

/**
 * Valida y sanea un estado guardado o importado. Devuelve solo los campos válidos: los que
 * falten o no sirvan se quedan fuera, y quien llama los completa con el estado inicial.
 * Nunca lanza errores. No comprueba que `cadena` o `cadenasActivas` sean cadenas conocidas
 * (eso lo hace estado.ts con CADENAS_DISPONIBLES).
 */
export function sanearEstado(datos: unknown): Partial<Estado> {
  if (!esObjeto(datos)) return {};
  const o = datos;
  const sesionActiva = propia(o, 'sesion');
  const descansoFin = propia(o, 'descansoFin');
  const e: Campos<Estado> = {
    version: propia(o, 'version') === 1 ? 1 : undefined,
    perfil: perfil(propia(o, 'perfil')),
    perfilConfigurado: booleano(propia(o, 'perfilConfigurado')),
    rutinas: lista(propia(o, 'rutinas'), LIMITES_DATOS.rutinas, rutina),
    semana: semana(propia(o, 'semana')),
    historial: lista(propia(o, 'historial'), LIMITES_DATOS.historial, sesion),
    sesion: sesionActiva === null ? null : sesion(sesionActiva),
    descansoFin: descansoFin === null ? null : fecha(descansoFin),
    descansoTotal: numero(propia(o, 'descansoTotal'), 0, 3600, true),
    plan: plan(propia(o, 'plan')),
    cadena: id(propia(o, 'cadena')),
    marcados: diccionario(propia(o, 'marcados'), booleano),
    extras: lista(propia(o, 'extras'), LIMITES_DATOS.extras, extra),
    elecciones: diccionario(propia(o, 'elecciones'), (v) => numero(v, 0, 1000, true)),
    tema: tema(propia(o, 'tema')),
    cadenasActivas: lista(propia(o, 'cadenasActivas'), LIMITES_DATOS.cadenas, id),
    sugerenciasOcultas: lista(propia(o, 'sugerenciasOcultas'), LIMITES_DATOS.sugerenciasOcultas, id),
  };
  return compactar<Estado>(e);
}

/** Error de una copia que no se puede importar. `motivo` lo usa copia.ts para el mensaje. */
export class ErrorCopia extends Error {
  readonly motivo: 'grande' | 'formato';
  constructor(motivo: 'grande' | 'formato') {
    super(motivo === 'grande' ? 'La copia es demasiado grande' : 'No es una copia de esta app');
    this.name = 'ErrorCopia';
    this.motivo = motivo;
  }
}

/** Bytes de un texto en UTF-8 (sin copiarlo). */
function bytesUtf8(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c < 0xdc00 ? (i++, 4) : 3;
  }
  return n;
}

/**
 * Lee el texto de una copia de seguridad: comprueba el tamaño, lo interpreta como JSON y
 * verifica que es una copia de esta app. Lanza `ErrorCopia` o `SyntaxError`. El resultado
 * hay que pasarlo por `sanearEstado`.
 */
export function leerCopia(textoCopia: string): Objeto {
  // Comprobación barata primero: cada carácter ocupa al menos 1 byte.
  if (textoCopia.length > TAMANO_MAXIMO_COPIA || bytesUtf8(textoCopia) > TAMANO_MAXIMO_COPIA) throw new ErrorCopia('grande');
  const datos: unknown = JSON.parse(textoCopia);
  if (!esObjeto(datos) || propia(datos, 'version') !== 1 || !Array.isArray(propia(datos, 'historial'))) throw new ErrorCopia('formato');
  return datos;
}

// ---------------------------------------------------------------------------
// Content Security Policy

/**
 * Servidores de las fotos de productos (campo `foto` de los precios). Si una cadena cambia
 * de servidor, sus fotos dejan de verse (la app las oculta) hasta que se añada aquí y en
 * public/_headers.
 */
export const DOMINIOS_FOTOS = [
  'prod-mercadona.imgix.net', // Mercadona
  'www.dia.es', // Dia
  'static.carrefour.es', // Carrefour
  'www.lidl.es', // Lidl
  's7g10.scene7.com', // Aldi
  'prd.an-pcm.com', // Aldi
] as const;

/** ¿Se puede mostrar esta foto con la CSP? (https y uno de DOMINIOS_FOTOS). */
export function fotoPermitida(url: unknown): url is string {
  if (typeof url !== 'string' || url.length > 2000) return false;
  let u: URL;
  try {
    u = new URL(url); // URL.canParse no existe en Safari 16
  } catch {
    return false;
  }
  return u.protocol === 'https:' && !u.username && !u.password && !u.port && (DOMINIOS_FOTOS as readonly string[]).includes(u.hostname);
}

/**
 * CSP de la app. En `<meta>` no valen `frame-ancestors` ni `report-to`; como cabecera
 * (public/_headers) se añade `frame-ancestors 'none'`.
 */
export function politicaCSP({ cabecera = false } = {}): string {
  const directivas: [string, ...string[]][] = [
    ['default-src', "'self'"],
    ['script-src', "'self'"],
    ['style-src', "'self'"],
    ['img-src', "'self'", 'data:', ...DOMINIOS_FOTOS.map((d) => `https://${d}`)],
    ['font-src', "'self'"],
    ['connect-src', "'self'"],
    ['manifest-src', "'self'"],
    ['worker-src', "'self'"],
    ['frame-src', "'none'"],
    ['object-src', "'none'"],
    ['base-uri', "'none'"],
    ['form-action', "'none'"],
    // Ningún código de la app escribe HTML como texto (innerHTML…): el navegador lo bloquea.
    // La única política, `sw`, la crea src/pwa.ts y solo admite la URL del service worker.
    ['require-trusted-types-for', "'script'"],
    ['trusted-types', 'sw'],
    ['upgrade-insecure-requests'],
  ];
  if (cabecera) directivas.push(['frame-ancestors', "'none'"]);
  return directivas.map((d) => d.join(' ')).join('; ');
}

/** Política de referer: las tiendas no ven desde qué página se piden sus fotos. */
export const POLITICA_REFERER = 'no-referrer';
