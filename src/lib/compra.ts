// Lista de la compra y costes a partir de los precios del día (public/data/precios.json).
import { INGREDIENTES, INGREDIENTES_POR_ID, type Seccion } from '../data/ingredientes.ts';

export interface OpcionProducto {
  nombre: string;
  marca: string | null;
  precio: number;
  eurKg: number;
  g: number | null;
  url: string | null;
  foto: string | null;
}

export interface Precios {
  generado: string;
  fuente: { nombre: string; url: string; actualizado: string };
  cadenas: { id: string; nombre: string; productos: number; fresco: boolean }[];
  ingredientes: Record<string, Record<string, OpcionProducto[]>>;
}

export function mejorOpcion(precios: Precios, cadena: string, id: string, eleccion?: number): OpcionProducto | null {
  const ops = precios.ingredientes[id]?.[cadena];
  if (!ops?.length) return null;
  return ops[Math.min(eleccion ?? 0, ops.length - 1)];
}

/** Coste proporcional de unos gramos (lo que "cuesta" una ración, no el envase entero). */
export function costeGramos(precios: Precios, cadena: string, id: string, gramos: number): number | null {
  const op = mejorOpcion(precios, cadena, id);
  return op ? (op.eurKg * gramos) / 1000 : null;
}

export interface LineaCompra {
  id: string;
  nombre: string;
  seccion: Seccion | 'Otros';
  gramos: number;
  producto: OpcionProducto | null;
  envases: number | null;
  coste: number | null;
}

/** Envases que hay que comprar de un producto y lo que cuestan (al peso si no tiene envase fijo). */
export function costeCompra(producto: OpcionProducto, gramos: number): { envases: number | null; coste: number } {
  if (producto.g && producto.g > 0) {
    const envases = Math.max(1, Math.ceil(gramos / producto.g - 0.05));
    return { envases, coste: envases * producto.precio };
  }
  return { envases: null, coste: (producto.eurKg * gramos) / 1000 };
}

/**
 * Producto que sale más barato para la cantidad que hace falta (no siempre el más barato por kilo:
 * para 140 g de aguacate compensa uno suelto antes que una malla de 730 g).
 */
export function opcionPorDefecto(precios: Precios, cadena: string, id: string, gramos: number): number {
  const ops = precios.ingredientes[id]?.[cadena] ?? [];
  let mejor = 0;
  let minimo = Infinity;
  ops.forEach((op, i) => {
    const { coste } = costeCompra(op, gramos);
    if (coste < minimo - 0.005) {
      minimo = coste;
      mejor = i;
    }
  });
  return mejor;
}

/** Sin `eleccion`, elige el producto que sale más barato para esos gramos. */
export function lineaCompra(precios: Precios | null, cadena: string, id: string, gramos: number, eleccion?: number): LineaCompra {
  const ing = INGREDIENTES_POR_ID[id];
  const producto = precios ? mejorOpcion(precios, cadena, id, eleccion ?? opcionPorDefecto(precios, cadena, id, gramos)) : null;
  let envases: number | null = null;
  let coste: number | null = null;
  if (producto) ({ envases, coste } = costeCompra(producto, gramos));
  return { id, nombre: ing?.nombre ?? id, seccion: ing?.seccion ?? 'Otros', gramos, producto, envases, coste };
}

/**
 * Clave de `estado.elecciones` para el producto elegido de un ingrediente en una cadena.
 * La elección es por cadena porque cada una tiene su propia lista de opciones.
 */
export const claveEleccion = (cadena: string, id: string) => `${cadena}/${id}`;

/** Índice del producto elegido (si no hay, el primero: el más barato por kg). */
export function eleccionDe(elecciones: Record<string, number>, cadena: string, id: string): number | undefined {
  // `elecciones[id]` sin cadena: formato antiguo, se respeta por compatibilidad.
  return elecciones[claveEleccion(cadena, id)] ?? elecciones[id];
}

export function listaCompra(
  precios: Precios | null,
  cadena: string,
  necesidades: Record<string, number>,
  elecciones: Record<string, number> = {},
): LineaCompra[] {
  const orden = INGREDIENTES.map((i) => i.id);
  return Object.entries(necesidades)
    .filter(([, g]) => g > 0)
    .sort(([a], [b]) => orden.indexOf(a) - orden.indexOf(b))
    .map(([id, g]) => lineaCompra(precios, cadena, id, g, eleccionDe(elecciones, cadena, id)));
}

/** Dónde sale más barato un ingrediente (con la opción más barata de cada cadena). */
export function masBarato(
  precios: Precios,
  id: string,
  gramos: number,
  excluir?: string,
): { cadena: string; nombre: string; linea: LineaCompra } | null {
  let mejor: { cadena: string; nombre: string; linea: LineaCompra } | null = null;
  for (const c of precios.cadenas) {
    if (c.id === excluir) continue;
    const linea = lineaCompra(precios, c.id, id, gramos);
    if (linea.coste != null && (!mejor || linea.coste < (mejor.linea.coste ?? Infinity)))
      mejor = { cadena: c.id, nombre: c.nombre, linea };
  }
  return mejor;
}

export interface ResumenCadena {
  id: string;
  nombre: string;
  total: number;
  encontrados: number;
  faltan: string[];
}

export function resumenPorCadena(precios: Precios, necesidades: Record<string, number>): ResumenCadena[] {
  return precios.cadenas.map((c) => {
    const lineas = listaCompra(precios, c.id, necesidades);
    const conPrecio = lineas.filter((l) => l.coste != null);
    return {
      id: c.id,
      nombre: c.nombre,
      total: conPrecio.reduce((a, l) => a + (l.coste ?? 0), 0),
      encontrados: conPrecio.length,
      faltan: lineas.filter((l) => l.coste == null).map((l) => l.nombre),
    };
  });
}

/** Comprar cada ingrediente donde sale más barato (entre las cadenas indicadas). */
export function cestaOptima(precios: Precios, necesidades: Record<string, number>, cadenas: string[]) {
  const reparto: Record<string, { nombre: string; total: number; productos: number }> = {};
  let total = 0;
  let sinPrecio = 0;
  for (const [id, g] of Object.entries(necesidades)) {
    let mejor: { cadena: string; coste: number } | null = null;
    for (const c of cadenas) {
      const l = lineaCompra(precios, c, id, g);
      if (l.coste != null && (!mejor || l.coste < mejor.coste)) mejor = { cadena: c, coste: l.coste };
    }
    if (!mejor) {
      sinPrecio++;
      continue;
    }
    total += mejor.coste;
    const nombre = precios.cadenas.find((x) => x.id === mejor.cadena)?.nombre ?? mejor.cadena;
    reparto[mejor.cadena] ??= { nombre, total: 0, productos: 0 };
    reparto[mejor.cadena].total += mejor.coste;
    reparto[mejor.cadena].productos++;
  }
  return { total, sinPrecio, reparto: Object.values(reparto).sort((a, b) => b.total - a.total) };
}

export const euros = (n: number) =>
  n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
