// Plan semanal de comidas: elige recetas según el estilo y escala las raciones
// para acercarse a las calorías objetivo de cada día.
import { INGREDIENTES_POR_ID } from '../data/ingredientes.ts';
import { MOMENTOS, RECETAS, RECETAS_POR_ID, type Momento, type Receta } from '../data/recetas.ts';
import type { Estilo, Objetivos } from './nutricion.ts';

export interface Macros {
  kcal: number;
  proteina: number;
  hidratos: number;
  grasa: number;
}

/** Recetas elegidas para cada día (0 = lunes) y momento. */
export type PlanSemana = Partial<Record<Momento, string>>[];

export const MACROS_CERO: Macros = { kcal: 0, proteina: 0, hidratos: 0, grasa: 0 };

export function sumar(a: Macros, b: Macros): Macros {
  return {
    kcal: a.kcal + b.kcal,
    proteina: a.proteina + b.proteina,
    hidratos: a.hidratos + b.hidratos,
    grasa: a.grasa + b.grasa,
  };
}

export function macrosIngrediente(id: string, gramos: number): Macros {
  const ing = INGREDIENTES_POR_ID[id];
  if (!ing) return MACROS_CERO;
  const f = gramos / 100;
  return { kcal: ing.n[0] * f, proteina: ing.n[1] * f, hidratos: ing.n[2] * f, grasa: ing.n[3] * f };
}

export function macrosReceta(receta: Receta, factor = 1): Macros {
  return receta.ingredientes.reduce((m, [id, g]) => sumar(m, macrosIngrediente(id, g * factor)), MACROS_CERO);
}

export function momentosDelDia(comidasDia: 3 | 4): Momento[] {
  return MOMENTOS.map((m) => m.id).filter((m) => comidasDia === 4 || m !== 'merienda');
}

export function recetasPermitidas(momento: Momento, estilo: Estilo): Receta[] {
  return RECETAS.filter((r) => {
    if (r.momento !== momento) return false;
    if (estilo === 'vegetariana') return r.etiquetas.includes('veg');
    if (estilo === 'mediterranea') return r.etiquetas.includes('med') || r.momento === 'desayuno';
    return true;
  });
}

/** Genera un plan de 7 días rotando las recetas para que haya variedad. */
export function generarPlan(estilo: Estilo, comidasDia: 3 | 4, semilla = 0): PlanSemana {
  return Array.from({ length: 7 }, (_, dia) => {
    const comidas: Partial<Record<Momento, string>> = {};
    momentosDelDia(comidasDia).forEach((momento, k) => {
      const opciones = recetasPermitidas(momento, estilo);
      if (opciones.length) comidas[momento] = opciones[(dia * (k + 1) + semilla + k) % opciones.length].id;
    });
    return comidas;
  });
}

/** Siguiente receta válida para un momento (botón "Cambiar"). */
export function siguienteReceta(actual: string | undefined, momento: Momento, estilo: Estilo): string | undefined {
  const opciones = recetasPermitidas(momento, estilo);
  if (!opciones.length) return undefined;
  const i = opciones.findIndex((r) => r.id === actual);
  return opciones[(i + 1) % opciones.length].id;
}

export interface ComidaDelDia {
  momento: Momento;
  receta: Receta;
  factor: number;
  gramos: [string, number][];
  macros: Macros;
}

export interface DiaCalculado {
  comidas: ComidaDelDia[];
  total: Macros;
  factor: number;
}

const FACTOR_MIN = 0.6;
const FACTOR_MAX = 1.8;

/** Redondea gramos a algo cocinable (huevos a piezas, resto de 5 en 5 g). */
export function redondearGramos(id: string, g: number): number {
  const ud = INGREDIENTES_POR_ID[id]?.unidad;
  if (ud) return Math.max(1, Math.round(g / ud.g)) * ud.g;
  return Math.max(5, Math.round(g / 5) * 5);
}

/** Calcula un día: escala todas las recetas por igual para acercarse a las kcal objetivo. */
export function calcularDia(dia: Partial<Record<Momento, string>>, momentos: Momento[], objetivo: Objetivos): DiaCalculado {
  const recetas = momentos
    .map((m) => ({ momento: m, receta: RECETAS_POR_ID[dia[m] ?? ''] }))
    .filter((x) => x.receta);
  const base = recetas.reduce((m, x) => sumar(m, macrosReceta(x.receta)), MACROS_CERO);
  const factor = base.kcal > 0 ? Math.min(FACTOR_MAX, Math.max(FACTOR_MIN, objetivo.kcal / base.kcal)) : 1;
  const comidas = recetas.map(({ momento, receta }) => {
    const gramos = receta.ingredientes.map(([id, g]) => [id, redondearGramos(id, g * factor)] as [string, number]);
    const macros = gramos.reduce((m, [id, g]) => sumar(m, macrosIngrediente(id, g)), MACROS_CERO);
    return { momento, receta, factor, gramos, macros };
  });
  const total = comidas.reduce((m, c) => sumar(m, c.macros), MACROS_CERO);
  return { comidas, total, factor };
}

export function calcularSemana(plan: PlanSemana, momentos: Momento[], objetivo: Objetivos): DiaCalculado[] {
  return plan.map((dia) => calcularDia(dia, momentos, objetivo));
}

/** Gramos totales de cada ingrediente en la semana. */
export function ingredientesSemana(dias: DiaCalculado[]): Record<string, number> {
  const total: Record<string, number> = {};
  for (const d of dias) for (const c of d.comidas) for (const [id, g] of c.gramos) total[id] = (total[id] ?? 0) + g;
  return total;
}

export function textoCantidad(id: string, g: number): string {
  const ud = INGREDIENTES_POR_ID[id]?.unidad;
  if (ud) {
    const n = Math.round(g / ud.g);
    return `${n} ${n === 1 ? ud.nombre : ud.plural}`;
  }
  return g >= 1000 ? `${(g / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 })} kg` : `${Math.round(g)} g`;
}
