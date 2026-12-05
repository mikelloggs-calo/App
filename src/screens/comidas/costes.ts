// Cálculos de la pestaña Comidas: lo que cuesta cada comida y el día con los precios de hoy.
import { costeGramos, type Precios } from '../../lib/compra.ts';
import type { Momento } from '../../data/recetas.ts';
import type { DiaCalculado } from '../../lib/plan.ts';

// ---------------------------------------------------------------- Costes

export interface CosteIngrediente {
  coste: number;
  /** Cadena de la que sale el precio (la elegida o, si no lo tiene, la más barata de las demás). */
  cadena: string;
  otraCadena: boolean;
}

/** Coste proporcional de unos gramos en la cadena elegida o, si no lo vende, en la más barata de las demás. */
export function costeIngrediente(precios: Precios, cadena: string, id: string, gramos: number): CosteIngrediente | null {
  const propio = costeGramos(precios, cadena, id, gramos);
  if (propio != null) return { coste: propio, cadena, otraCadena: false };
  let mejor: CosteIngrediente | null = null;
  for (const c of precios.cadenas) {
    if (c.id === cadena) continue;
    const v = costeGramos(precios, c.id, id, gramos);
    if (v != null && (!mejor || v < mejor.coste)) mejor = { coste: v, cadena: c.id, otraCadena: true };
  }
  return mejor;
}

export interface CosteLista {
  total: number;
  /** Ingredientes sin precio en ninguna cadena */
  sinPrecio: string[];
  /** Ingredientes cuyo precio sale de otra cadena */
  deOtras: { id: string; cadena: string }[];
  porIngrediente: Record<string, CosteIngrediente | null>;
}

export function costeLista(precios: Precios, cadena: string, gramos: [string, number][]): CosteLista {
  const res: CosteLista = { total: 0, sinPrecio: [], deOtras: [], porIngrediente: {} };
  for (const [id, g] of gramos) {
    const c = costeIngrediente(precios, cadena, id, g);
    res.porIngrediente[id] = c;
    if (!c) {
      if (!res.sinPrecio.includes(id)) res.sinPrecio.push(id);
      continue;
    }
    res.total += c.coste;
    if (c.otraCadena && !res.deOtras.some((x) => x.id === id)) res.deOtras.push({ id, cadena: c.cadena });
  }
  return res;
}

export function costeDia(precios: Precios, cadena: string, dia: DiaCalculado): CosteLista {
  return costeLista(precios, cadena, dia.comidas.flatMap((c) => c.gramos));
}

/** Coste del día y de cada comida de una vez (para memoizarlo junto en la pantalla). */
export function costesDelDia(precios: Precios, cadena: string, dia: DiaCalculado): { dia: CosteLista; comidas: Partial<Record<Momento, CosteLista>> } {
  const comidas: Partial<Record<Momento, CosteLista>> = {};
  for (const c of dia.comidas) comidas[c.momento] = costeLista(precios, cadena, c.gramos);
  return { dia: costeDia(precios, cadena, dia), comidas };
}

export const nombreCadena = (precios: Precios | null, id: string) =>
  precios?.cadenas.find((c) => c.id === id)?.nombre ?? id;
