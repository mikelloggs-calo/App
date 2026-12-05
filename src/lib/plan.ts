// Plan semanal de comidas: elige recetas según tu estilo y lo que prefieres evitar, y
// multiplica las cantidades por el número de raciones (personas que comen).
// A propósito, no calcula calorías ni nutrientes.
import { INGREDIENTES_POR_ID } from '../data/ingredientes.ts';
import { MOMENTOS, RECETAS, RECETAS_POR_ID, type Momento, type Receta } from '../data/recetas.ts';
import type { Estilo } from './nutricion.ts';

/** Recetas elegidas para cada día (0 = lunes) y momento. */
export type PlanSemana = Partial<Record<Momento, string>>[];

export function momentosDelDia(comidasDia: 3 | 4): Momento[] {
  return MOMENTOS.map((m) => m.id).filter((m) => comidasDia === 4 || m !== 'merienda');
}

/** Recetas de un momento que encajan con el estilo y no llevan nada de `evitar`. */
export function recetasPermitidas(momento: Momento, estilo: Estilo, evitar: string[] = []): Receta[] {
  return RECETAS.filter((r) => {
    if (r.momento !== momento) return false;
    if (evitar.length && r.ingredientes.some(([id]) => evitar.includes(id))) return false;
    if (estilo === 'vegetariana') return r.etiquetas.includes('veg');
    if (estilo === 'mediterranea') return r.etiquetas.includes('med') || r.momento === 'desayuno';
    return true;
  });
}

/** Generador pseudoaleatorio con semilla (mulberry32): misma semilla, mismo plan. */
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

function barajar<T>(lista: T[], azar: () => number): T[] {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Ingrediente "principal" de un plato (legumbre, pescado, carne, huevo, tofu), para no repetirlo en comida y cena. */
const PRINCIPALES = ['pollo', 'pavo', 'ternera', 'salmon', 'merluza', 'atun', 'lentejas', 'garbanzos', 'tofu', 'huevos'];
const principal = (r: Receta) => r.ingredientes.find(([id]) => PRINCIPALES.includes(id))?.[0];

/**
 * Genera un plan de 7 días. Baraja las recetas de cada momento con la semilla y las va
 * recorriendo para no repetir en días seguidos; además intenta que la comida y la cena
 * del mismo día no se basen en el mismo ingrediente principal.
 */
export function generarPlan(estilo: Estilo, comidasDia: 3 | 4, semilla = 0, evitar: string[] = []): PlanSemana {
  const azar = aleatorio(semilla * 7919 + 17);
  const momentos = momentosDelDia(comidasDia);
  const ordenes = momentos.map((m) => barajar(recetasPermitidas(m, estilo, evitar), azar));
  const punteros = momentos.map(() => 0);
  return Array.from({ length: 7 }, () => {
    const comidas: Partial<Record<Momento, string>> = {};
    const usados = new Set<string>();
    momentos.forEach((m, k) => {
      const ops = ordenes[k];
      if (!ops.length) return;
      let elegido = 0;
      if (m === 'comida' || m === 'cena') {
        for (let i = 0; i < ops.length; i++) {
          const p = principal(ops[(punteros[k] + i) % ops.length]);
          if (!p || !usados.has(p)) {
            elegido = i;
            break;
          }
        }
      }
      const receta = ops[(punteros[k] + elegido) % ops.length];
      // Intercambia para no saltarse la receta que se ha pospuesto.
      if (elegido > 0) {
        const a = punteros[k] % ops.length;
        const b = (punteros[k] + elegido) % ops.length;
        [ops[a], ops[b]] = [ops[b], ops[a]];
      }
      punteros[k]++;
      comidas[m] = receta.id;
      const p = principal(receta);
      if (p && (m === 'comida' || m === 'cena')) usados.add(p);
    });
    return comidas;
  });
}

/**
 * Adapta un plan guardado al estilo, número de comidas y preferencias actuales: rellena las
 * tomas que faltan y sustituye solo las recetas que ya no encajan. Devuelve null si no hay
 * nada que cambiar.
 */
export function ajustarPlan(plan: PlanSemana, estilo: Estilo, comidasDia: 3 | 4, evitar: string[] = []): PlanSemana | null {
  const momentos = momentosDelDia(comidasDia);
  let cambiado = plan.length !== 7;
  const nuevo = Array.from({ length: 7 }, (_, dia) => {
    const comidas = { ...(plan[dia] ?? {}) };
    momentos.forEach((m, k) => {
      const opciones = recetasPermitidas(m, estilo, evitar);
      if (opciones.some((r) => r.id === comidas[m])) return;
      if (!opciones.length) {
        if (comidas[m] !== undefined) {
          delete comidas[m];
          cambiado = true;
        }
        return;
      }
      comidas[m] = opciones[(dia * (k + 1) + k) % opciones.length].id;
      cambiado = true;
    });
    return comidas;
  });
  return cambiado ? nuevo : null;
}

/** Siguiente receta válida para un momento (botón "Cambiar"). */
export function siguienteReceta(actual: string | undefined, momento: Momento, estilo: Estilo, evitar: string[] = []): string | undefined {
  const opciones = recetasPermitidas(momento, estilo, evitar);
  if (!opciones.length) return undefined;
  const i = opciones.findIndex((r) => r.id === actual);
  return opciones[(i + 1) % opciones.length].id;
}

export interface ComidaDelDia {
  momento: Momento;
  receta: Receta;
  /** Cantidades para todas las raciones */
  gramos: [string, number][];
}

export interface DiaCalculado {
  comidas: ComidaDelDia[];
}

/** Redondea gramos a algo cocinable (huevos a piezas, resto de 5 en 5 g). */
export function redondearGramos(id: string, g: number): number {
  const ud = INGREDIENTES_POR_ID[id]?.unidad;
  if (ud) return Math.max(1, Math.round(g / ud.g)) * ud.g;
  return Math.max(5, Math.round(g / 5) * 5);
}

const racionesValidas = (r: number) => (Number.isFinite(r) && r > 0 ? r : 1);

/** Recetas del día con las cantidades multiplicadas por las raciones. */
export function calcularDia(dia: Partial<Record<Momento, string>>, momentos: Momento[], raciones: number): DiaCalculado {
  const n = racionesValidas(raciones);
  const comidas = momentos
    .map((m) => ({ momento: m, receta: RECETAS_POR_ID[dia?.[m] ?? ''] }))
    .filter((x) => x.receta)
    .map(({ momento, receta }) => ({
      momento,
      receta,
      gramos: receta.ingredientes.map(([id, g]) => [id, redondearGramos(id, g * n)] as [string, number]),
    }));
  return { comidas };
}

export function calcularSemana(plan: PlanSemana, momentos: Momento[], raciones: number): DiaCalculado[] {
  return plan.map((dia) => calcularDia(dia, momentos, raciones));
}

/** Gramos totales de cada ingrediente en la semana. */
export function ingredientesSemana(dias: DiaCalculado[]): Record<string, number> {
  const total: Record<string, number> = {};
  for (const d of dias) for (const c of d.comidas) for (const [id, g] of c.gramos) total[id] = (total[id] ?? 0) + g;
  return total;
}

export function textoCantidad(id: string, g: number): string {
  const ing = INGREDIENTES_POR_ID[id];
  const ud = ing?.unidad;
  if (ud) {
    const n = Math.round(g / ud.g);
    return `${n} ${n === 1 ? ud.nombre : ud.plural}`;
  }
  if (ing?.liquido) return g >= 1000 ? `${(g / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 })} L` : `${Math.round(g)} ml`;
  return g >= 1000 ? `${(g / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 })} kg` : `${Math.round(g)} g`;
}
