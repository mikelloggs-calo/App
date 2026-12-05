// Descarga los precios del día y genera public/data/precios.json para la app.
//
// Fuente: EasyCompra-datos (https://github.com/elopositor/EasyCompra-datos), que cada día
// a las 06:00 UTC publica el catálogo online de Mercadona, Dia, Carrefour y Lidl leído de
// sus webs, con nutrición de Open Food Facts. Uso personal y no comercial.
//
// Uso:  node scripts/precios.ts            (descarga)
//       PRECIOS_DIR=/ruta node scripts/precios.ts   (lee <cadena>.json de una carpeta)

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXCLUIR_SIEMPRE, INGREDIENTES, type Ingrediente } from '../src/data/ingredientes.ts';
import { gramosEnvase, norm, precioPorKg, precioPorKgDetalle, type ProductoCrudo } from '../src/lib/precio.ts';

const BASE = 'https://raw.githubusercontent.com/elopositor/EasyCompra-datos/main/';
const CADENAS: Record<string, string> = {
  mercadona: 'Mercadona',
  dia: 'Dia',
  carrefour: 'Carrefour',
  lidl: 'Lidl',
};
const ALTERNATIVAS = 3;
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const salida = join(raiz, 'public', 'data', 'precios.json');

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
  const siempre = new RegExp(EXCLUIR_SIEMPRE);
  const lista: (OpcionProducto & { fiable: boolean })[] = [];
  for (const p of productos) {
    const n = norm(p.name);
    if (!buscar.test(n) || siempre.test(n) || (excluir && excluir.test(n))) continue;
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

function proteinaPorEuro(cadena: string, productos: ProductoCrudo[]) {
  const siempre = new RegExp(EXCLUIR_SIEMPRE);
  const out = [];
  for (const p of productos) {
    const prot = p.proteins_100g;
    const kcal = p.energy_kcal_100g;
    // Solo alimentos donde la proteína aporta al menos un 25 % de las calorías.
    if (prot == null || prot < 8 || !kcal || (prot * 4) / kcal < 0.25) continue;
    const n = norm(p.name);
    if (siempre.test(n) || /suplement|polvo|barrita|batido|snack|chips|frit|galleta|chocolate|cacao|salsa|pate|untable|harina|reposteria|preparado|torrezno|corteza|relleno/.test(n)) continue;
    const eurKg = precioPorKg(p);
    if (!eurKg || eurKg < 0.5) continue;
    out.push({
      cadena,
      nombre: p.name.trim(),
      precio: p.unit_price as number,
      eurKg: Math.round(eurKg * 100) / 100,
      prot100: prot,
      kcal100: p.energy_kcal_100g ?? null,
      gProtEuro: Math.round(((prot * 10) / eurKg) * 10) / 10,
      url: p.share_url ?? null,
    });
  }
  return out;
}

async function main() {
  const indice = (await leerJson('index.json')) as {
    updated_at: string;
    supermarkets: Record<string, { file: string; count: number; fresh: boolean }>;
  };
  const ingredientes: Record<string, Record<string, OpcionProducto[]>> = {};
  const cadenas = [];
  let ranking: ReturnType<typeof proteinaPorEuro> = [];

  for (const [id, nombre] of Object.entries(CADENAS)) {
    const info = indice.supermarkets[id];
    if (!info) continue;
    const datos = await leerJson(info.file);
    const productos = (Array.isArray(datos) ? datos : []) as ProductoCrudo[];
    cadenas.push({ id, nombre, productos: productos.length, fresco: info.fresh });
    let encontrados = 0;
    for (const ing of INGREDIENTES) {
      const opciones = candidatos(productos, ing).slice(0, ALTERNATIVAS);
      if (opciones.length) {
        (ingredientes[ing.id] ??= {})[id] = opciones;
        encontrados++;
      }
    }
    ranking = ranking.concat(proteinaPorEuro(id, productos));
    console.log(`${nombre}: ${productos.length} productos, ${encontrados}/${INGREDIENTES.length} ingredientes encontrados`);
  }

  ranking.sort((a, b) => b.gProtEuro - a.gProtEuro);
  ranking = ranking.filter((r, i) => ranking.findIndex((x) => x.cadena === r.cadena && x.nombre === r.nombre) === i);
  const resultado = {
    generado: new Date().toISOString(),
    fuente: {
      nombre: 'EasyCompra-datos',
      url: 'https://github.com/elopositor/EasyCompra-datos',
      actualizado: indice.updated_at,
    },
    cadenas,
    ingredientes,
    proteinaPorEuro: ranking.slice(0, 40),
  };
  await mkdir(dirname(salida), { recursive: true });
  await writeFile(salida, JSON.stringify(resultado));
  console.log(`Escrito ${salida}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
