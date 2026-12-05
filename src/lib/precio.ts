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
