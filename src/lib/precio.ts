// Utilidades para normalizar productos de supermercado: precio por kg y tamaño del envase.
import type { Ingrediente } from '../data/ingredientes.ts';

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
  energy_kcal_100g?: number | null;
  proteins_100g?: number | null;
  carbohydrates_100g?: number | null;
  fat_100g?: number | null;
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
  // "pack 3 latas de 80 g" (con "de": cada envase pesa eso; "3 ud 600 g" es el total)
  m = t.match(/(\d+)\s*(?:latas|botes|tarrinas|uds?|unidades|envases|sobres|bolsas)\s*de\s*(\d+(?:[.,]\d+)?)\s*(kg|gr|g|l|ml|cl)\b/);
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

/**
 * Precio por kg (o por litro) de un producto para un ingrediente dado.
 * Devuelve null si no se puede determinar con seguridad.
 */
export function precioPorKg(p: ProductoCrudo, ing?: Pick<Ingrediente, 'unidad'>): number | null {
  if (p.unit_price == null || !(p.unit_price > 0)) return null;
  const f = norm(p.reference_format ?? '');
  const rp = p.reference_price;
  const gUnidad = ing?.unidad?.g;

  if (rp != null && rp > 0) {
    if (['kg', 'kilo', 'l', 'litro'].includes(f)) return rp;
    if (['100 g', '100g', '100 ml', '100 ml.', '100ml'].includes(f)) return rp * 10;
    if (['dz', 'docena'].includes(f) && gUnidad) return rp / ((12 * gUnidad) / 1000);
    if (['ud', 'unidad', 'u'].includes(f) && gUnidad) return rp / (gUnidad / 1000);
  }

  // Sin precio de referencia: lo calculamos con el tamaño que indica el nombre.
  const tam = leerTamano(p.name);
  if (tam.uds && gUnidad) return p.unit_price / ((tam.uds * gUnidad) / 1000);
  if (tam.g && tam.g >= 20) return p.unit_price / (tam.g / 1000);
  return null;
}

/** Gramos que trae un envase (para saber cuántos hay que comprar). */
export function gramosEnvase(p: ProductoCrudo, ing?: Pick<Ingrediente, 'unidad'>): number | null {
  const tam = leerTamano(p.name);
  if (tam.uds && ing?.unidad) return tam.uds * ing.unidad.g;
  if (tam.g && tam.g >= 20) return tam.g;
  const kg = precioPorKg(p, ing);
  if (kg && p.unit_price) {
    const g = (p.unit_price / kg) * 1000;
    // Redondeo a 5 g para quitar ruido de céntimos.
    return Math.round(g / 5) * 5 || null;
  }
  return null;
}
