// Utilidades para normalizar productos de supermercado: precio por kg y tamaño del envase.
import type { Ingrediente } from '../data/ingredientes.ts';
import type { OpcionProducto, Precios } from './compra.ts';

export interface ProductoCrudo {
  supermarket?: string;
  id?: string;
  name: string;
  brand?: string | null;
  unit_price: number | null;
  reference_price?: number | null;
  reference_format?: string | null;
  share_url?: string | null;
  photo_url?: string | null;
  /** Categoría de la tienda, si la da (solo Aldi): "Charcutería > Pollo, pavo y jamón cocido". */
  categoria?: string | null;
}

/** Minúsculas y sin tildes, para comparar nombres. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const num = (s: string) => parseFloat(s.replace(',', '.'));

/**
 * Lee el tamaño del envase del nombre del producto.
 * Devuelve gramos (o mililitros, que tratamos igual) y/o número de unidades.
 */
export function leerTamano(nombre: string): { g?: number; uds?: number } {
  const t = norm(nombre);
  const aG = (v: number, u: string) =>
    u === 'kg' || u === 'l' ? v * 1000 : u === 'cl' ? v * 10 : v; // g, gr, ml

  // "6 x 125 g", "pack de 4 x 120 g", "2x80g"
  let m = t.match(/(\d+)\s*x\s*(\d+(?:[.,]\d+)?)\s*(kg|gr|g|l|ml|cl)\b/);
  if (m) return { g: parseInt(m[1], 10) * aG(num(m[2]), m[3]) };
  // "pack 3 latas de 80 g", "pack de 6 briks de 200 ml" (con "de": cada envase pesa eso;
  // "3 ud 600 g" es el total)
  m = t.match(/(\d+)\s*(?:latas?|botes?|tarrinas?|uds?|unidades|envases?|sobres?|bolsas?|briks?|bricks?|botellas?)\s*de\s*(\d+(?:[.,]\d+)?)\s*(kg|gr|g|l|ml|cl)\b/);
  if (m) return { g: parseInt(m[1], 10) * aG(num(m[2]), m[3]) };
  // "5 kg + 1 kg" (promociones con producto de regalo)
  m = t.match(/(\d+(?:[.,]\d+)?)\s*(kg|gr|g|l|ml|cl)\s*\+\s*(\d+(?:[.,]\d+)?)\s*(kg|gr|g|l|ml|cl)\b/);
  if (m) return { g: aG(num(m[1]), m[2]) + aG(num(m[3]), m[4]) };

  const out: { g?: number; uds?: number } = {};
  // Última cantidad con unidad de peso o volumen: "1 kg", "400 g", "1,5 kg aprox", "(5kg)"
  const pesos = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*(kg|gr|g|l|ml|cl)\b/g)];
  if (pesos.length) {
    const p = pesos[pesos.length - 1];
    out.g = aG(num(p[1]), p[2]);
  }
  m = t.match(/(\d+)\s*(?:unidades|uds?\.?|u\.)(?:\s|$|\))/);
  if (m) out.uds = parseInt(m[1], 10);
  if (/\bdocena\b/.test(t) && !out.uds) out.uds = 12;
  if (/media docena/.test(t)) out.uds = 6;
  return out;
}

/** Venta a peso sin tamaño en el nombre: el precio que publica la tienda es el del kilo. */
function esGranel(nombre: string): boolean {
  return /\bgranel\b/.test(norm(nombre));
}

export type OrigenPrecio = 'referencia' | 'nombre' | 'granel';

/**
 * Precio por kg y de dónde sale: del precio de referencia que publica la tienda (fiable),
 * del tamaño leído en el nombre (puede fallar) o de la venta a granel.
 */
export function precioPorKgDetalle(
  p: ProductoCrudo,
  ing?: Pick<Ingrediente, 'unidad'>,
): { eurKg: number; origen: OrigenPrecio } | null {
  if (p.unit_price == null || !(p.unit_price > 0)) return null;
  const f = norm(p.reference_format ?? '');
  const rp = p.reference_price;
  const gUnidad = ing?.unidad?.g;

  if (rp != null && rp > 0) {
    if (['kg', 'kilo', 'l', 'litro'].includes(f)) return { eurKg: rp, origen: 'referencia' };
    if (['100 g', '100g', '100 ml', '100 ml.', '100ml'].includes(f)) return { eurKg: rp * 10, origen: 'referencia' };
    // Mercadona usa "dz" y "dc"; Dia, "DOCENA".
    if (['dz', 'dc', 'docena'].includes(f) && gUnidad) return { eurKg: rp / ((12 * gUnidad) / 1000), origen: 'referencia' };
    if (['ud', 'unidad', 'u'].includes(f) && gUnidad) return { eurKg: rp / (gUnidad / 1000), origen: 'referencia' };
  }

  // Sin precio de referencia: lo calculamos con el tamaño que indica el nombre.
  const tam = leerTamano(p.name);
  if (tam.uds && gUnidad) return { eurKg: p.unit_price / ((tam.uds * gUnidad) / 1000), origen: 'nombre' };
  if (tam.g && tam.g >= 20) return { eurKg: p.unit_price / (tam.g / 1000), origen: 'nombre' };
  if (!tam.g && !tam.uds && rp == null && esGranel(p.name)) return { eurKg: p.unit_price, origen: 'granel' };
  return null;
}

/**
 * Precio por kg (o por litro) de un producto para un ingrediente dado.
 * Devuelve null si no se puede determinar con seguridad.
 */
export function precioPorKg(p: ProductoCrudo, ing?: Pick<Ingrediente, 'unidad'>): number | null {
  return precioPorKgDetalle(p, ing)?.eurKg ?? null;
}

/**
 * Quita el ruido de céntimos al deducir el envase de precio ÷ precio por kg:
 * 8995 g → 9000 g, 559,7 g → 560 g, pero 720 g se queda en 720 g.
 */
export function redondearEnvase(g: number): number {
  for (const paso of [100, 50, 25, 10]) {
    const r = Math.round(g / paso) * paso;
    if (r > 0 && Math.abs(r - g) / g < 0.002) return r;
  }
  return Math.max(5, Math.round(g / 5) * 5);
}

/** Gramos que trae un envase (para saber cuántos hay que comprar). Null si se vende a peso. */
export function gramosEnvase(p: ProductoCrudo, ing?: Pick<Ingrediente, 'unidad'>): number | null {
  const tam = leerTamano(p.name);
  if (tam.uds && ing?.unidad) return tam.uds * ing.unidad.g;
  if (tam.g && tam.g >= 20) return tam.g;
  const d = precioPorKgDetalle(p, ing);
  if (!d || d.origen === 'granel' || !p.unit_price) return null;
  const g = (p.unit_price / d.eurKg) * 1000;
  // Productos que se cuentan por piezas (huevos): múltiplo exacto de la pieza.
  if (ing?.unidad) return Math.max(1, Math.round(g / ing.unidad.g)) * ing.unidad.g;
  return redondearEnvase(g);
}

// ---------------------------------------------------------------------------------------
// Archivos de precios publicados (public/data/precios/), uno por supermercado.
//
// - index.json: metadatos (fecha, fuente y cadenas con nº de productos y tamaño del archivo).
// - <cadena>.json: los productos de esa cadena para cada ingrediente, en formato compacto
//   para que pese poco (se descarga solo si el supermercado está activo en Ajustes):
//     { v: 1, id, u: [prefijo, sufijo], f: [prefijo, sufijo], i: { <ingrediente>: Fila[] } }
//   Fila = [nombre, precio, eurKg, g, url, foto]. `url` y `foto` van sin el prefijo y el
//   sufijo comunes a toda la cadena (u y f): "30006/pechugas-pollo…" en vez de la URL
//   entera. `marca` no se publica: la app no la usa.
// ---------------------------------------------------------------------------------------

/** Opciones de producto por ingrediente de una sola cadena (lo que lleva <cadena>.json). */
export type IngredientesCadena = Record<string, OpcionProducto[]>;

export interface CadenaIndice {
  id: string;
  nombre: string;
  /** Productos del catálogo leído (no solo los emparejados). */
  productos: number;
  fresco: boolean;
  /** Tamaño de <id>.json en bytes, y comprimido (lo que se descarga de verdad). */
  bytes: number;
  gzip: number;
  /** Ingredientes con al menos un producto en esa cadena. */
  encontrados: number;
}

export interface IndicePrecios {
  v: 1;
  generado: string;
  fuente: Precios['fuente'];
  /** Ingredientes que busca la app (para "32 de 42"). */
  ingredientes: number;
  cadenas: CadenaIndice[];
}

type Fila = [nombre: string, precio: number, eurKg: number, g: number | null, url: string | null, foto: string | null];

export interface ArchivoCadena {
  v: 1;
  id: string;
  u: [string, string];
  f: [string, string];
  i: Record<string, Fila[]>;
}

/** Ids de cadena válidos como nombre de archivo (nada de rutas). */
export const ID_CADENA = /^[a-z0-9_-]{1,32}$/;

function prefijoComun(textos: string[]): string {
  if (textos.length < 2) return '';
  let p = textos[0];
  for (const t of textos) while (!t.startsWith(p)) p = p.slice(0, -1);
  return p;
}

function sufijoComun(textos: string[]): string {
  if (textos.length < 2) return '';
  let s = textos[0];
  for (const t of textos) while (!t.endsWith(s)) s = s.slice(1);
  return s;
}

/** Prefijo y sufijo que comparten todas las URL (para no repetirlos en cada producto). */
function afijos(urls: (string | null)[]): [string, string] {
  const lista = urls.filter((u): u is string => !!u);
  const pre = prefijoComun(lista);
  const suf = sufijoComun(lista.map((u) => u.slice(pre.length)));
  return [pre, suf];
}

const recortar = (u: string | null, [pre, suf]: [string, string]) =>
  u == null ? null : u.slice(pre.length, u.length - suf.length);

export function codificarCadena(id: string, ingredientes: IngredientesCadena): ArchivoCadena {
  const ops = Object.values(ingredientes).flat();
  const u = afijos(ops.map((o) => o.url));
  const f = afijos(ops.map((o) => o.foto));
  const i: Record<string, Fila[]> = {};
  for (const [ing, lista] of Object.entries(ingredientes))
    i[ing] = lista.map((o) => [o.nombre, o.precio, o.eurKg, o.g, recortar(o.url, u), recortar(o.foto, f)]);
  return { v: 1, id, u, f, i };
}

const esNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const texto = (s: unknown): string => (typeof s === 'string' ? s : '');

/** Solo URL https: lo que viene de fuera nunca acaba como `javascript:` en un enlace o imagen. */
function urlSegura(parte: unknown, [pre, suf]: [string, string]): string | null {
  if (typeof parte !== 'string') return null;
  const u = pre + parte + suf;
  return /^https:\/\/[^\s"'<>]+$/.test(u) ? u : null;
}

function leerAfijos(a: unknown): [string, string] {
  return Array.isArray(a) ? [texto(a[0]), texto(a[1])] : ['', ''];
}

/** Lee <cadena>.json. Descarta filas mal formadas; lanza un error si el archivo no es válido. */
export function decodificarCadena(datos: unknown): IngredientesCadena {
  const a = datos as Partial<ArchivoCadena> | null;
  if (!a || typeof a !== 'object' || a.v !== 1 || !a.i || typeof a.i !== 'object') throw new Error('Archivo de precios no válido');
  const u = leerAfijos(a.u);
  const f = leerAfijos(a.f);
  const res: IngredientesCadena = {};
  for (const [ing, filas] of Object.entries(a.i)) {
    if (!Array.isArray(filas)) continue;
    const ops: OpcionProducto[] = [];
    for (const fila of filas) {
      if (!Array.isArray(fila)) continue;
      const [nombre, precio, eurKg, g] = fila;
      if (typeof nombre !== 'string' || !esNum(precio) || !esNum(eurKg) || !(eurKg > 0)) continue;
      ops.push({
        nombre,
        marca: null,
        precio,
        eurKg,
        g: esNum(g) && g > 0 ? g : null,
        url: urlSegura(fila[4], u),
        foto: urlSegura(fila[5], f),
      });
    }
    // Claves de un JSON externo: nada que pueda tocar el prototipo del objeto.
    if (ops.length && ing !== '__proto__' && ing !== 'constructor' && ing !== 'prototype') res[ing] = ops;
  }
  return res;
}

/** Lee index.json (y descarta cadenas con un id que no sirva de nombre de archivo). */
export function leerIndice(datos: unknown): IndicePrecios {
  const d = datos as Partial<IndicePrecios> | null;
  if (!d || typeof d !== 'object' || !Array.isArray(d.cadenas)) throw new Error('Índice de precios no válido');
  const fuente = (d.fuente ?? {}) as Partial<Precios['fuente']>;
  return {
    v: 1,
    generado: texto(d.generado),
    fuente: { nombre: texto(fuente.nombre), url: urlSegura(fuente.url, ['', '']) ?? '', actualizado: texto(fuente.actualizado) },
    ingredientes: esNum(d.ingredientes) ? d.ingredientes : 0,
    cadenas: d.cadenas
      .filter((c) => c && typeof c === 'object' && typeof c.id === 'string' && ID_CADENA.test(c.id))
      .map((c) => ({
        id: c.id,
        nombre: texto(c.nombre) || c.id,
        productos: esNum(c.productos) ? c.productos : 0,
        fresco: c.fresco !== false,
        bytes: esNum(c.bytes) ? c.bytes : 0,
        gzip: esNum(c.gzip) ? c.gzip : 0,
        encontrados: esNum(c.encontrados) ? c.encontrados : 0,
      })),
  };
}

/**
 * Junta los archivos cargados en el objeto `Precios` de siempre: `cadenas` solo lleva las
 * cadenas pedidas que estén cargadas, en el orden del índice.
 */
export function combinarPrecios(indice: IndicePrecios, datos: Record<string, IngredientesCadena>, ids: readonly string[]): Precios {
  const cadenas = indice.cadenas
    .filter((c) => ids.includes(c.id) && datos[c.id])
    .map(({ id, nombre, productos, fresco }) => ({ id, nombre, productos, fresco }));
  const ingredientes: Precios['ingredientes'] = {};
  for (const c of cadenas) for (const [ing, ops] of Object.entries(datos[c.id])) (ingredientes[ing] ??= {})[c.id] = ops;
  return { generado: indice.generado, fuente: indice.fuente, cadenas, ingredientes };
}

// ---------------------------------------------------------------------------------------
// Carga en la app: el índice y solo los archivos de las cadenas activas, en paralelo.
// Independiente de React para poder probarlo; `usePrecios` (estado.ts) lo envuelve.
// ---------------------------------------------------------------------------------------

export type PedirJson = (ruta: string, signal: AbortSignal) => Promise<unknown>;

/** Petición real: rutas relativas para que funcione igual en / que en /App/ (GitHub Pages). */
export const pedirJsonPrecios: PedirJson = async (ruta, signal) => {
  // no-cache: revalida con el servidor (304 si no ha cambiado) y sin red usa la copia del SW.
  const r = await fetch(`./data/precios/${ruta}`, { cache: 'no-cache', signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

export interface FotoCarga {
  indice: IndicePrecios | null;
  errorIndice: string | null;
  /** Cadenas ya cargadas (se conservan aunque se desactiven: no se vuelven a pedir). */
  datos: Readonly<Record<string, IngredientesCadena>>;
  /** Cadenas activas cuyo archivo falló, con el motivo. */
  fallos: Readonly<Record<string, string>>;
}

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class CargadorPrecios {
  private foto: FotoCarga = { indice: null, errorIndice: null, datos: {}, fallos: {} };
  private oyentes = new Set<() => void>();
  private enCurso = new Map<string, AbortController>();
  private ctlIndice: AbortController | null = null;
  /** null = todas las del índice. */
  private activas: readonly string[] | null = null;
  private pedir: PedirJson;

  constructor(pedir: PedirJson = pedirJsonPrecios) {
    this.pedir = pedir;
  }

  suscribir = (oyente: () => void) => {
    this.oyentes.add(oyente);
    return () => {
      this.oyentes.delete(oyente);
    };
  };

  obtener = (): FotoCarga => this.foto;

  private cambiar(cambio: Partial<FotoCarga>) {
    this.foto = { ...this.foto, ...cambio };
    for (const o of this.oyentes) o();
  }

  /** Pide el índice (una vez; se reintenta si falló o se canceló). */
  iniciar() {
    if (this.foto.indice || this.ctlIndice) return;
    const ctl = new AbortController();
    this.ctlIndice = ctl;
    if (this.foto.errorIndice) this.cambiar({ errorIndice: null });
    this.pedir('index.json', ctl.signal)
      .then(leerIndice)
      .then(
        (indice) => {
          if (ctl.signal.aborted) return;
          this.ctlIndice = null;
          this.cambiar({ indice });
          this.sincronizar();
        },
        (e) => {
          if (ctl.signal.aborted) return;
          this.ctlIndice = null;
          this.cambiar({ errorIndice: mensaje(e) });
        },
      );
  }

  /** Cambia las cadenas activas: cancela lo que ya no hace falta y pide lo que falta. */
  activar(ids: readonly string[] | null) {
    this.activas = ids;
    this.sincronizar();
  }

  /** Ids activos que existen en el índice (en su orden). */
  idsActivos(): string[] {
    const { indice } = this.foto;
    if (!indice) return [];
    return indice.cadenas.map((c) => c.id).filter((id) => !this.activas || this.activas.includes(id));
  }

  private sincronizar() {
    if (!this.foto.indice) return;
    const ids = this.idsActivos();
    for (const [id, ctl] of this.enCurso)
      if (!ids.includes(id)) {
        ctl.abort();
        this.enCurso.delete(id);
      }
    // Un fallo de una cadena desactivada se olvida: al volver a activarla se reintenta.
    const fallos = Object.fromEntries(Object.entries(this.foto.fallos).filter(([id]) => ids.includes(id)));
    if (Object.keys(fallos).length !== Object.keys(this.foto.fallos).length) this.cambiar({ fallos });
    for (const id of ids) {
      if (this.foto.datos[id] || this.foto.fallos[id] || this.enCurso.has(id)) continue;
      this.cargarCadena(id);
    }
  }

  private cargarCadena(id: string) {
    const ctl = new AbortController();
    this.enCurso.set(id, ctl);
    const fin = () => {
      if (this.enCurso.get(id) === ctl) this.enCurso.delete(id);
    };
    this.pedir(`${id}.json`, ctl.signal)
      .then(decodificarCadena)
      .then(
        (ing) => {
          if (ctl.signal.aborted) return;
          fin();
          this.cambiar({ datos: { ...this.foto.datos, [id]: ing } });
        },
        (e) => {
          if (ctl.signal.aborted) return;
          fin();
          this.cambiar({ fallos: { ...this.foto.fallos, [id]: mensaje(e) } });
        },
      );
  }

  /** Cancela todo lo que esté en marcha (al desmontar). Lo ya cargado se conserva. */
  cerrar() {
    this.ctlIndice?.abort();
    this.ctlIndice = null;
    for (const ctl of this.enCurso.values()) ctl.abort();
    this.enCurso.clear();
  }
}

export interface ResumenCarga {
  precios: Precios | null;
  error: string | null;
  cargando: boolean;
  /** Ids de las cadenas activas que no se pudieron cargar. */
  fallidas: string[];
  /** Ids de las cadenas activas que aún se están descargando. */
  pendientes: string[];
}

/**
 * Lo que ve la app a partir del estado de la carga. Mientras se descarga la primera tanda
 * (`yaMostrado` falso) no se enseñan precios a medias, para que la tienda elegida no cambie
 * de golpe; después, al activar otra cadena se siguen viendo las ya cargadas mientras llega.
 */
export function resumirCarga(foto: FotoCarga, activas: readonly string[] | null, yaMostrado: boolean): ResumenCarga {
  const { indice } = foto;
  if (!indice) {
    return { precios: null, error: foto.errorIndice, cargando: !foto.errorIndice, fallidas: [], pendientes: [] };
  }
  const ids = indice.cadenas.map((c) => c.id).filter((id) => !activas || activas.includes(id));
  const fallidas = ids.filter((id) => foto.fallos[id]);
  const cargadas = ids.filter((id) => foto.datos[id]);
  const pendientes = ids.filter((id) => !foto.datos[id] && !foto.fallos[id]);
  const nombre = (id: string) => indice.cadenas.find((c) => c.id === id)?.nombre ?? id;
  if (!ids.length) {
    return { precios: null, error: 'Hoy no hay precios de los supermercados elegidos', cargando: false, fallidas, pendientes };
  }
  if (pendientes.length && (!yaMostrado || !cargadas.length)) {
    return { precios: null, error: null, cargando: true, fallidas, pendientes };
  }
  if (!cargadas.length) {
    return {
      precios: null,
      error: `No se han podido cargar los precios de ${fallidas.map(nombre).join(', ')}`,
      cargando: false,
      fallidas,
      pendientes,
    };
  }
  return { precios: combinarPrecios(indice, foto.datos, cargadas), error: null, cargando: false, fallidas, pendientes };
}
