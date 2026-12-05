// Descarga los precios del día y genera public/data/precios/ para la app:
//   - index.json: fecha, fuente y supermercados (productos, tamaño de su archivo…).
//   - <cadena>.json: productos de cada ingrediente en esa cadena, en formato compacto
//     (ver codificarCadena en src/lib/precio.ts). La app solo descarga los de las cadenas
//     activas en Ajustes.
//
// Fuente: EasyCompra-datos (https://github.com/elopositor/EasyCompra-datos), que cada día
// a las 06:00 UTC publica el catálogo online de Mercadona, Dia, Carrefour y Lidl leído de
// sus webs. Aldi no está ahí: se lee de su propia web (ver scripts/aldi.ts).
// Uso personal y no comercial.
//
// Uso:  node scripts/precios.ts            (descarga)
//       PRECIOS_DIR=/ruta node scripts/precios.ts   (lee <cadena>.json de una carpeta)

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { EXCLUIR_SIEMPRE, INGREDIENTES, type Ingrediente } from '../src/data/ingredientes.ts';
import { descargarAldi } from './aldi.ts';
import {
  codificarCadena,
  gramosEnvase,
  norm,
  precioPorKgDetalle,
  type CadenaIndice,
  type IndicePrecios,
  type IngredientesCadena,
  type ProductoCrudo,
} from '../src/lib/precio.ts';

const BASE = 'https://raw.githubusercontent.com/elopositor/EasyCompra-datos/main/';
const CADENAS: Record<string, string> = {
  mercadona: 'Mercadona',
  dia: 'Dia',
  carrefour: 'Carrefour',
  lidl: 'Lidl',
};
const ALTERNATIVAS = 4;
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const carpeta = join(raiz, 'public', 'data', 'precios');
/** Archivo único de versiones anteriores: se borra para que no se publique desfasado. */
const antiguo = join(raiz, 'public', 'data', 'precios.json');

async function leerJson(nombre: string): Promise<unknown> {
  const dir = process.env.PRECIOS_DIR;
  if (dir) return JSON.parse(await readFile(join(dir, nombre), 'utf8'));
  for (let intento = 1; ; intento++) {
    try {
      const r = await fetch(BASE + nombre, { headers: { 'User-Agent': 'app-entreno-compra (uso personal)' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (intento >= 3) throw new Error(`No se pudo descargar ${nombre}: ${(e as Error).message}`);
      await new Promise((ok) => setTimeout(ok, 2000 * intento));
    }
  }
}

export interface OpcionProducto {
  nombre: string;
  marca: string | null;
  precio: number;
  eurKg: number;
  g: number | null;
  url: string | null;
  foto: string | null;
}

export function candidatos(productos: ProductoCrudo[], ing: Ingrediente): OpcionProducto[] {
  const buscar = new RegExp(ing.buscar);
  const excluir = ing.excluir ? new RegExp(ing.excluir) : null;
  const excluirCat = ing.excluirCategoria ? new RegExp(ing.excluirCategoria) : null;
  const siempre = new RegExp(EXCLUIR_SIEMPRE);
  const lista: (OpcionProducto & { fiable: boolean })[] = [];
  for (const p of productos) {
    const n = norm(p.name);
    if (!buscar.test(n) || siempre.test(n) || (excluir && excluir.test(n))) continue;
    if (excluirCat && p.categoria && excluirCat.test(norm(p.categoria))) continue;
    const det = precioPorKgDetalle(p, ing);
    if (!det || !isFinite(det.eurKg)) continue;
    const eurKg = det.eurKg;
    lista.push({
      fiable: det.origen !== 'nombre',
      nombre: p.name.trim(),
      marca: p.brand ?? null,
      precio: p.unit_price as number,
      eurKg: Math.round(eurKg * 100) / 100,
      g: gramosEnvase(p, ing),
      url: p.share_url ?? null,
      foto: p.photo_url ?? null,
    });
  }
  if (!lista.length) return [];
  // Quita precios por kg absurdamente bajos cuando salen de leer el tamaño en el nombre
  // (suelen ser tamaños mal leídos). El precio de referencia de la tienda no se toca:
  // una bolsa de zanahorias a 1,20 €/kg es real aunque las ralladas cuesten 6 €/kg.
  const orden = lista.map((o) => o.eurKg).sort((a, b) => a - b);
  const mediana = orden[Math.floor(orden.length / 2)];
  return lista
    .filter((o) => o.fiable || o.eurKg >= mediana * 0.3)
    .map(({ fiable: _, ...o }): OpcionProducto => o)
    .sort((a, b) => a.eurKg - b.eurKg || a.precio - b.precio)
    // Sin duplicados con el mismo nombre y precio.
    .filter((o, i, arr) => arr.findIndex((x) => x.nombre === o.nombre && x.precio === o.precio) === i);
}

/** Ingredientes de una cadena: hasta ALTERNATIVAS productos por ingrediente, del más barato por kg. */
export function emparejar(productos: ProductoCrudo[]): IngredientesCadena {
  const res: IngredientesCadena = {};
  for (const ing of INGREDIENTES) {
    const opciones = candidatos(productos, ing).slice(0, ALTERNATIVAS);
    if (opciones.length) res[ing.id] = opciones;
  }
  return res;
}

/** Contenido de <cadena>.json y su entrada en el índice. */
export function archivoCadena(
  info: { id: string; nombre: string; productos: number; fresco: boolean },
  ingredientes: IngredientesCadena,
): { json: string; entrada: CadenaIndice } {
  const json = JSON.stringify(codificarCadena(info.id, ingredientes));
  const bytes = Buffer.byteLength(json);
  const gzip = gzipSync(json, { level: 9 }).length;
  return { json, entrada: { ...info, bytes, gzip, encontrados: Object.keys(ingredientes).length } };
}

async function main() {
  const indice = (await leerJson('index.json')) as {
    updated_at: string;
    supermarkets: Record<string, { file: string; count: number; fresh: boolean }>;
  };
  const archivos: { id: string; json: string; entrada: CadenaIndice }[] = [];
  const anadir = (info: { id: string; nombre: string; productos: number; fresco: boolean }, productos: ProductoCrudo[]) => {
    const { json, entrada } = archivoCadena(info, emparejar(productos));
    archivos.push({ id: info.id, json, entrada });
    console.log(
      `${info.nombre}: ${productos.length} productos, ${entrada.encontrados}/${INGREDIENTES.length} ingredientes encontrados, ` +
        `${(entrada.bytes / 1024).toFixed(1)} KB (${(entrada.gzip / 1024).toFixed(1)} KB comprimido)`,
    );
  };

  for (const [id, nombre] of Object.entries(CADENAS)) {
    const info = indice.supermarkets[id];
    if (!info) continue;
    const datos = await leerJson(info.file);
    const productos = (Array.isArray(datos) ? datos : []) as ProductoCrudo[];
    anadir({ id, nombre, productos: productos.length, fresco: info.fresh }, productos);
  }

  // Aldi: si su web falla, se publica igual con el resto de cadenas.
  let aldi: ProductoCrudo[] | null = null;
  try {
    aldi = process.env.PRECIOS_DIR
      ? ((await leerJson('aldi.json').catch(() => null)) as ProductoCrudo[] | null)
      : await descargarAldi((m) => console.warn(m));
  } catch (e) {
    console.warn(`Aviso: sin precios de Aldi hoy (${(e as Error).message})`);
  }
  if (aldi?.length) {
    anadir({ id: 'aldi', nombre: 'Aldi', productos: aldi.length, fresco: true }, aldi);
    if (process.env.ALDI_GUARDAR) await writeFile(process.env.ALDI_GUARDAR, JSON.stringify(aldi));
  }

  const resultado: IndicePrecios = {
    v: 1,
    generado: new Date().toISOString(),
    fuente: {
      nombre: aldi?.length ? 'EasyCompra-datos y web de Aldi' : 'EasyCompra-datos',
      url: 'https://github.com/elopositor/EasyCompra-datos',
      actualizado: indice.updated_at,
    },
    ingredientes: INGREDIENTES.length,
    cadenas: archivos.map((a) => a.entrada),
  };
  // Se rehace la carpeta entera: así no queda el archivo de una cadena que hoy no está.
  await rm(carpeta, { recursive: true, force: true });
  await rm(antiguo, { force: true });
  await mkdir(carpeta, { recursive: true });
  for (const a of archivos) await writeFile(join(carpeta, `${a.id}.json`), a.json);
  await writeFile(join(carpeta, 'index.json'), JSON.stringify(resultado));
  const total = archivos.reduce((s, a) => s + a.entrada.gzip, 0);
  console.log(`Escrito ${carpeta} (${archivos.length} cadenas, ${(total / 1024).toFixed(1)} KB comprimido en total)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
