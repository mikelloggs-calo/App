// Cálculos de la pestaña Comidas: costes del día y recomendaciones basadas en tus datos.
import { INGREDIENTES_POR_ID } from '../../data/ingredientes.ts';
import { costeGramos, type Precios, type ProductoProteina } from '../../lib/compra.ts';
import type { Estilo, Objetivos } from '../../lib/nutricion.ts';
import { PROTEINA_MIN_TOMA, redondearGramos, textoCantidad, type ComidaDelDia, type DiaCalculado } from '../../lib/plan.ts';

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

export const nombreCadena = (precios: Precios | null, id: string) =>
  precios?.cadenas.find((c) => c.id === id)?.nombre ?? id;

// ---------------------------------------------------------------- Proteína

/** Candidatos para completar la proteína del día y la ración máxima razonable de cada uno (g). */
export const COMPLEMENTOS: { id: string; max: number; carne?: boolean }[] = [
  { id: 'queso_batido', max: 500 },
  { id: 'claras', max: 300 },
  { id: 'atun', max: 160, carne: true },
  { id: 'skyr', max: 500 },
  { id: 'pollo', max: 250, carne: true },
  { id: 'lentejas', max: 400 },
];

export interface Complemento {
  id: string;
  nombre: string;
  gramos: number;
  cantidad: string;
  proteina: number;
  kcal: number;
  /** g de proteína por euro según el precio del producto y la nutrición de referencia */
  gProtEuro: number | null;
  coste: number | null;
  cadena: string | null;
  otraCadena: boolean;
  /** true si la ración máxima no cubre todo el déficit */
  parcial: boolean;
}

/**
 * Elige el complemento con más gramos de proteína por euro en la cadena elegida (si no hay
 * ninguno con precio allí, mira las demás). Sin precios, el de más proteína por caloría.
 */
export function complementoProteina(
  precios: Precios | null,
  cadena: string,
  deficit: number,
  estilo: Estilo,
): Complemento | null {
  if (deficit <= 0) return null;
  const candidatos = COMPLEMENTOS.filter((c) => !(estilo === 'vegetariana' && c.carne) && INGREDIENTES_POR_ID[c.id]);
  type Valorado = { c: (typeof COMPLEMENTOS)[number]; eurKg: number | null; cadena: string | null; otra: boolean; ratio: number };
  const valorar = (soloCadena: boolean): Valorado[] =>
    candidatos.flatMap((c) => {
      const prot100 = INGREDIENTES_POR_ID[c.id].n[1];
      if (!precios) return [];
      const cadenas = soloCadena ? [cadena] : precios.cadenas.map((x) => x.id).filter((x) => x !== cadena);
      let mejor: Valorado | null = null;
      for (const cad of cadenas) {
        const eurKg = costeGramos(precios, cad, c.id, 1000);
        if (eurKg == null || eurKg <= 0) continue;
        const ratio = (prot100 * 10) / eurKg;
        if (!mejor || ratio > mejor.ratio) mejor = { c, eurKg, cadena: cad, otra: !soloCadena, ratio };
      }
      return mejor ? [mejor] : [];
    });
  let opciones = valorar(true);
  if (!opciones.length) opciones = valorar(false);
  let elegido: Valorado | undefined = opciones.sort((a, b) => b.ratio - a.ratio)[0];
  if (!elegido) {
    // Sin precios: el de más proteína por caloría.
    const c = [...candidatos].sort((a, b) => {
      const na = INGREDIENTES_POR_ID[a.id].n;
      const nb = INGREDIENTES_POR_ID[b.id].n;
      return nb[1] / nb[0] - na[1] / na[0];
    })[0];
    if (!c) return null;
    elegido = { c, eurKg: null, cadena: null, otra: false, ratio: 0 };
  }
  const ing = INGREDIENTES_POR_ID[elegido.c.id];
  const necesarios = (deficit / ing.n[1]) * 100;
  const gramos = redondearGramos(elegido.c.id, Math.min(elegido.c.max, necesarios));
  return {
    id: elegido.c.id,
    nombre: ing.nombre,
    gramos,
    cantidad: textoCantidad(elegido.c.id, gramos),
    proteina: (ing.n[1] * gramos) / 100,
    kcal: (ing.n[0] * gramos) / 100,
    gProtEuro: elegido.eurKg != null ? elegido.ratio : null,
    coste: elegido.eurKg != null ? (elegido.eurKg * gramos) / 1000 : null,
    cadena: elegido.cadena,
    otraCadena: elegido.otra,
    parcial: necesarios > elegido.c.max,
  };
}

/** Tomas con menos proteína de la que la ISSN asocia a una buena síntesis muscular (20 g). */
export function tomasBajasEnProteina(dia: DiaCalculado): ComidaDelDia[] {
  return dia.comidas.filter((c) => c.macros.proteina < PROTEINA_MIN_TOMA);
}

/** Gramos de proteína que faltan si el día queda más de un 10 % por debajo del objetivo (si no, 0). */
export function faltaProteina(dia: DiaCalculado, objetivos: Objetivos): number {
  const deficit = objetivos.proteina - dia.total.proteina;
  return deficit > objetivos.proteina * 0.1 ? deficit : 0;
}

// ---------------------------------------------------------------- Entreno

export interface ConsejoEntreno {
  rutina: string;
  /** Comida con más hidratos del día */
  comida: ComidaDelDia | null;
  hidratosDia: number;
  hidratosKg: number;
  /** Comida con más proteína (la mejor para después de entrenar) */
  postEntreno: ComidaDelDia | null;
}

export function consejoEntreno(dia: DiaCalculado, rutina: string | null, pesoKg: number): ConsejoEntreno | null {
  if (!rutina || !dia.comidas.length) return null;
  const masHidratos = [...dia.comidas].sort((a, b) => b.macros.hidratos - a.macros.hidratos)[0];
  const masProteina = [...dia.comidas].sort((a, b) => b.macros.proteina - a.macros.proteina)[0];
  return {
    rutina,
    comida: masHidratos,
    hidratosDia: dia.total.hidratos,
    hidratosKg: pesoKg > 0 ? dia.total.hidratos / pesoKg : 0,
    postEntreno: masProteina,
  };
}

// ---------------------------------------------------------------- Ranking

export function rankingProteina(precios: Precios, cadena: string | null, n = 8): ProductoProteina[] {
  return precios.proteinaPorEuro
    .filter((p) => !cadena || p.cadena === cadena)
    .sort((a, b) => b.gProtEuro - a.gProtEuro)
    .slice(0, n);
}
