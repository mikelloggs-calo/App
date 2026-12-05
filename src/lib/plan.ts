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

/**
 * Genera un plan de 7 días.
 * - Sin `objetivos`: rota las recetas para que haya variedad.
 * - Con `objetivos`: elige cada día la combinación de recetas que, una vez escalada a tus
 *   calorías, mejor cuadra con tu proteína, grasa e hidratos, evitando repetir (ver `planOptimizado`).
 */
export function generarPlan(estilo: Estilo, comidasDia: 3 | 4, semilla = 0, objetivos?: Objetivos): PlanSemana {
  if (objetivos) return planOptimizado(estilo, comidasDia, objetivos, semilla);
  return planRotativo(estilo, comidasDia, semilla);
}

function planRotativo(estilo: Estilo, comidasDia: 3 | 4, semilla: number): PlanSemana {
  return Array.from({ length: 7 }, (_, dia) => {
    const comidas: Partial<Record<Momento, string>> = {};
    momentosDelDia(comidasDia).forEach((momento, k) => {
      const opciones = recetasPermitidas(momento, estilo);
      if (opciones.length) comidas[momento] = opciones[(dia * (k + 1) + semilla + k) % opciones.length].id;
    });
    return comidas;
  });
}

/** Generador pseudoaleatorio con semilla (mulberry32): mismo número, mismo plan. */
export function aleatorio(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Proteína mínima por toma que la ISSN asocia a una buena síntesis muscular (20–40 g cada 3–4 h). */
export const PROTEINA_MIN_TOMA = 20;

/**
 * Puntuación de un día (menor = mejor): error de calorías, déficit de proteína (pesa más
 * que el exceso), desajuste de grasa e hidratos y tomas con menos de 20 g de proteína.
 */
export function puntuarDia(comidas: Macros[], objetivo: Objetivos): number {
  const base = comidas.reduce(sumar, MACROS_CERO);
  if (base.kcal <= 0) return Infinity;
  const f = Math.min(FACTOR_MAX, Math.max(FACTOR_MIN, objetivo.kcal / base.kcal));
  const kcal = base.kcal * f;
  const prot = base.proteina * f;
  let s = (2 * Math.abs(kcal - objetivo.kcal)) / objetivo.kcal;
  const dp = (objetivo.proteina - prot) / Math.max(1, objetivo.proteina);
  s += dp > 0 ? 3 * dp : 0.5 * Math.max(0, -dp - 0.15);
  s += Math.abs(base.grasa * f - objetivo.grasa) / Math.max(1, objetivo.grasa);
  s += (0.5 * Math.abs(base.hidratos * f - objetivo.hidratos)) / Math.max(1, objetivo.hidratos);
  for (const c of comidas) if (c.proteina * f < PROTEINA_MIN_TOMA) s += 0.08;
  return s;
}

/**
 * Plan "por calorías": para cada día prueba todas las combinaciones de recetas permitidas
 * y se queda con la que mejor cuadra con tus macros tras escalarla a tus calorías.
 * Penaliza repetir recetas en la semana (y sobre todo en días seguidos) y añade un poco
 * de azar con semilla para que "Regenerar semana" dé planes distintos.
 */
export function planOptimizado(estilo: Estilo, comidasDia: 3 | 4, objetivo: Objetivos, semilla = 0): PlanSemana {
  const momentos = momentosDelDia(comidasDia);
  const opciones = momentos.map((m) => recetasPermitidas(m, estilo).map((r) => ({ id: r.id, macros: macrosReceta(r) })));
  if (opciones.some((o) => !o.length)) return planRotativo(estilo, comidasDia, semilla);
  const azar = aleatorio(semilla * 7919 + 17);
  const usos: Record<string, number> = {};
  let ayer: string[] = [];
  const plan: PlanSemana = [];
  for (let dia = 0; dia < 7; dia++) {
    const ruido = opciones.map((ops) => ops.map(() => azar() * 0.25));
    const extra = opciones.map((ops, k) =>
      ops.map((o, j) => 0.35 * (usos[o.id] ?? 0) + (ayer[k] === o.id ? 0.6 : 0) + ruido[k][j]),
    );
    let mejor = Infinity;
    let eleccion: number[] = momentos.map(() => 0);
    const actual: number[] = [];
    const recorrer = (k: number, penal: number) => {
      if (k === momentos.length) {
        const s = penal + puntuarDia(actual.map((j, i) => opciones[i][j].macros), objetivo);
        if (s < mejor) {
          mejor = s;
          eleccion = [...actual];
        }
        return;
      }
      for (let j = 0; j < opciones[k].length; j++) {
        actual[k] = j;
        recorrer(k + 1, penal + extra[k][j]);
      }
    };
    recorrer(0, 0);
    const comidas: Partial<Record<Momento, string>> = {};
    eleccion.forEach((j, k) => {
      const id = opciones[k][j].id;
      comidas[momentos[k]] = id;
      usos[id] = (usos[id] ?? 0) + 1;
    });
    ayer = eleccion.map((j, k) => opciones[k][j].id);
    plan.push(comidas);
  }
  return plan;
}

/**
 * Adapta un plan guardado al estilo y número de comidas actuales: rellena las tomas que
 * faltan y sustituye las recetas que ya no encajan (p. ej. al pasar a vegetariano).
 * Devuelve null si no hay nada que cambiar.
 */
export function ajustarPlan(plan: PlanSemana, estilo: Estilo, comidasDia: 3 | 4): PlanSemana | null {
  const momentos = momentosDelDia(comidasDia);
  let cambiado = plan.length !== 7;
  const nuevo = Array.from({ length: 7 }, (_, dia) => {
    const comidas = { ...(plan[dia] ?? {}) };
    momentos.forEach((m, k) => {
      const opciones = recetasPermitidas(m, estilo);
      if (!opciones.length || opciones.some((r) => r.id === comidas[m])) return;
      comidas[m] = opciones[(dia * (k + 1) + k) % opciones.length].id;
      cambiado = true;
    });
    return comidas;
  });
  return cambiado ? nuevo : null;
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
