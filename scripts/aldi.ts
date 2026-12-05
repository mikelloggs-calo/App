// Lee el catálogo de ALDI España (www.aldi.es) y lo convierte al mismo formato que el resto
// de cadenas (ProductoCrudo). EasyCompra-datos no incluye Aldi, así que lo leemos de su web.
//
// Cómo: el mapa del sitio (sitemap) lista las páginas de categoría de /productos/. Cada
// subcategoría lleva dentro (en __NEXT_DATA__) todos sus productos con precio, formato de
// venta ("500 g unidad", "precio kg (a granel)") y precio por kilo o litro. Son unas 150
// páginas; se piden de una en una, con una pausa entre ellas, para no cargar su web.
// Los precios son los de la Península (Baleares y Canarias pueden variar). Uso personal.

import type { ProductoCrudo } from '../src/lib/precio.ts';

const WEB = 'https://www.aldi.es';
const MAPA_PAGINAS = `${WEB}/sitemaps/.aldi-nord-sitemap-pages.xml`;
const PAUSA_MS = 400;
const AGENTE = 'Mozilla/5.0 (compatible; app-entreno-compra; uso personal)';

/** Un producto tal como viene en la página (índice de búsqueda de Aldi). */
export interface ProductoAldi {
  objectID: string;
  name: string;
  productSlug?: string;
  salesUnit?: string | null;
  isAvailable?: boolean;
  isComingSoon?: boolean;
  currentPrice?: {
    priceValue?: number | null;
    basePrice?: { basePriceValue?: number | null; basePriceScale?: string | null }[] | null;
  } | null;
  assets?: { type?: string; url?: string }[] | null;
  /** Categorías de la web ("Charcutería > Pollo, pavo y jamón cocido"). */
  hierarchicalCategories?: { lvl0?: string[] | null; lvl1?: string[] | null } | null;
}

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function texto(url: string): Promise<string> {
  for (let intento = 1; ; intento++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': AGENTE, 'Accept-Language': 'es-ES' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (intento >= 3) throw new Error(`No se pudo descargar ${url}: ${(e as Error).message}`);
      await esperar(2000 * intento);
    }
  }
}

/** Páginas de subcategoría (/productos/<categoria>/<subcategoria>.html) del mapa del sitio. */
export function subcategorias(xml: string): string[] {
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  return [...new Set(urls.filter((u) => /\/productos\/[^/]+\/[^/]+\.html$/.test(u)))];
}

/** Productos que trae una página de categoría dentro de __NEXT_DATA__. */
export function productosDePagina(html: string): ProductoAldi[] {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return [];
  const datos = JSON.parse(m[1]);
  const resultados = datos?.props?.pageProps?.algoliaState?.initialResults ?? {};
  const lista: ProductoAldi[] = [];
  for (const indice of Object.values(resultados) as { results?: { hits?: ProductoAldi[] }[] }[])
    for (const r of indice.results ?? []) lista.push(...(r.hits ?? []));
  return lista;
}

/**
 * Convierte un producto de Aldi al formato común. El formato de venta se añade al nombre
 * ("Lenteja 1 kg") para que se lea el tamaño del envase igual que en las demás cadenas.
 */
export function aProductoCrudo(p: ProductoAldi): ProductoCrudo | null {
  const precio = p.currentPrice?.priceValue;
  if (!precio || !(precio > 0) || p.isAvailable === false || p.isComingSoon) return null;
  const venta = (p.salesUnit ?? '').trim();
  const granel = /a granel/i.test(venta);
  const formato = granel ? '' : venta.replace(/\s*\bunidad\b\s*$/i, '').trim();
  const base = p.currentPrice?.basePrice?.find((b) => b.basePriceValue && b.basePriceScale);
  let reference_price: number | null = null;
  let reference_format: string | null = null;
  if (granel) {
    reference_price = precio;
    reference_format = 'kg';
  } else if (base) {
    reference_price = base.basePriceValue ?? null;
    reference_format = (base.basePriceScale ?? '').replace('100-', '100 ');
  }
  const nombre = formato && formato.toLowerCase() !== 'set' ? `${p.name} ${formato}` : p.name;
  const cats = p.hierarchicalCategories;
  const categoria = (cats?.lvl1?.length ? cats.lvl1 : (cats?.lvl0 ?? [])).join(' | ') || null;
  return {
    supermarket: 'Aldi',
    id: `aldi_${p.objectID}`,
    name: nombre,
    brand: null,
    unit_price: precio,
    reference_price,
    reference_format,
    share_url: p.productSlug ? `${WEB}/producto/${p.productSlug}.html` : null,
    photo_url: p.assets?.find((a) => a.type === 'primary')?.url ?? p.assets?.[0]?.url ?? null,
    categoria,
  };
}

/** Descarga el catálogo completo de Aldi. Lanza un error si no consigue ningún producto. */
export async function descargarAldi(registro: (msg: string) => void = () => {}): Promise<ProductoCrudo[]> {
  const paginas = subcategorias(await texto(MAPA_PAGINAS));
  if (!paginas.length) throw new Error('El mapa del sitio de Aldi no lista categorías de productos');
  const vistos = new Map<string, ProductoCrudo>();
  let fallos = 0;
  for (const url of paginas) {
    try {
      for (const p of productosDePagina(await texto(url))) {
        const c = aProductoCrudo(p);
        if (c && !vistos.has(c.id!)) vistos.set(c.id!, c);
      }
    } catch (e) {
      fallos++;
      registro(`Aldi: ${(e as Error).message}`);
    }
    await esperar(PAUSA_MS);
  }
  if (!vistos.size) throw new Error(`Aldi: ningún producto en ${paginas.length} páginas (¿ha cambiado su web?)`);
  if (fallos) registro(`Aldi: ${fallos} de ${paginas.length} páginas fallaron`);
  return [...vistos.values()];
}
