// Cálculo de objetivos de calorías y macronutrientes.
//
// - Gasto en reposo: ecuación de Mifflin-St Jeor.
// - Gasto total: gasto en reposo × factor de actividad.
// - Proteína: la ISSN (Jäger et al., 2017) considera suficiente 1,4–2,0 g/kg/día para
//   quien entrena, y más alta (hasta 2,3–3,1 g/kg) en déficit calórico para conservar músculo.
// Es orientación general: no sustituye el consejo de un profesional sanitario.

export type Sexo = 'hombre' | 'mujer';
export type Actividad = 'sedentaria' | 'ligera' | 'moderada' | 'alta' | 'muy_alta';
export type Objetivo = 'definicion' | 'recomposicion' | 'mantenimiento' | 'volumen';
export type Estilo = 'omnivora' | 'mediterranea' | 'vegetariana';

export interface Perfil {
  sexo: Sexo;
  edad: number;
  alturaCm: number;
  pesoKg: number;
  actividad: Actividad;
  objetivo: Objetivo;
  estilo: Estilo;
  comidasDia: 3 | 4;
  /** Opcional: cómo quieres que te llame la app. */
  nombre?: string;
  /** Opcional: peso al que quieres llegar (kg). */
  pesoObjetivoKg?: number;
}

export const PERFIL_INICIAL: Perfil = {
  sexo: 'hombre',
  edad: 30,
  alturaCm: 178,
  pesoKg: 78,
  actividad: 'moderada',
  objetivo: 'recomposicion',
  estilo: 'omnivora',
  comidasDia: 4,
};

export const ACTIVIDADES: Record<Actividad, { nombre: string; detalle: string; factor: number }> = {
  sedentaria: { nombre: 'Sedentaria', detalle: 'Trabajo sentado y poco movimiento', factor: 1.2 },
  ligera: { nombre: 'Ligera', detalle: '1–3 entrenos por semana', factor: 1.375 },
  moderada: { nombre: 'Moderada', detalle: '3–5 entrenos por semana', factor: 1.55 },
  alta: { nombre: 'Alta', detalle: '6–7 entrenos por semana', factor: 1.725 },
  muy_alta: { nombre: 'Muy alta', detalle: 'Entrenos dobles o trabajo físico', factor: 1.9 },
};

export interface PlanObjetivo {
  nombre: string;
  descripcion: string;
  /** Multiplicador sobre el gasto total */
  ajuste: number;
  /** g de proteína por kg de peso */
  proteinaKg: number;
  /** % de las calorías que vienen de grasa */
  grasaPct: number;
}

export const OBJETIVOS: Record<Objetivo, PlanObjetivo> = {
  definicion: {
    nombre: 'Definición',
    descripcion: 'Perder grasa conservando músculo: déficit del 20 % y proteína alta.',
    ajuste: 0.8,
    proteinaKg: 2.2,
    grasaPct: 25,
  },
  recomposicion: {
    nombre: 'Recomposición',
    descripcion: 'Ganar algo de músculo y perder algo de grasa a la vez: déficit ligero.',
    ajuste: 0.95,
    proteinaKg: 2.0,
    grasaPct: 25,
  },
  mantenimiento: {
    nombre: 'Mantenimiento',
    descripcion: 'Mantener el peso y rendir en los entrenos.',
    ajuste: 1,
    proteinaKg: 1.6,
    grasaPct: 30,
  },
  volumen: {
    nombre: 'Volumen limpio',
    descripcion: 'Ganar músculo con un superávit moderado (+10 %) para no acumular grasa.',
    ajuste: 1.1,
    proteinaKg: 1.8,
    grasaPct: 25,
  },
};

export const ESTILOS: Record<Estilo, { nombre: string; descripcion: string }> = {
  omnivora: { nombre: 'Omnívora', descripcion: 'De todo: carne, pescado, huevos, lácteos y legumbres.' },
  mediterranea: { nombre: 'Mediterránea', descripcion: 'Más pescado, legumbres, verdura y aceite de oliva; poca carne roja.' },
  vegetariana: { nombre: 'Vegetariana', descripcion: 'Sin carne ni pescado; con huevos y lácteos.' },
};

export interface Objetivos {
  reposo: number;
  gastoTotal: number;
  kcal: number;
  proteina: number;
  grasa: number;
  hidratos: number;
  /** Cambio de peso esperado en kg/semana (negativo = pérdida) */
  cambioSemanal: number;
  /** true si se ha subido al mínimo de seguridad */
  limitado: boolean;
}

export function gastoReposo(p: Pick<Perfil, 'sexo' | 'edad' | 'alturaCm' | 'pesoKg'>): number {
  const base = 10 * p.pesoKg + 6.25 * p.alturaCm - 5 * p.edad;
  return p.sexo === 'hombre' ? base + 5 : base - 161;
}

export function calcularObjetivos(p: Perfil): Objetivos {
  const reposo = gastoReposo(p);
  const gastoTotal = reposo * ACTIVIDADES[p.actividad].factor;
  const plan = OBJETIVOS[p.objetivo];
  let kcal = gastoTotal * plan.ajuste;
  // Nunca por debajo del gasto en reposo ni de un mínimo general.
  const minimo = Math.max(reposo, p.sexo === 'hombre' ? 1500 : 1200);
  const limitado = kcal < minimo;
  if (limitado) kcal = minimo;
  kcal = Math.round(kcal / 10) * 10;

  const proteina = Math.round(plan.proteinaKg * p.pesoKg);
  const grasa = Math.round((kcal * plan.grasaPct) / 100 / 9);
  const hidratos = Math.max(0, Math.round((kcal - proteina * 4 - grasa * 9) / 4));
  const cambioSemanal = Math.round((((kcal - gastoTotal) * 7) / 7700) * 100) / 100;
  return {
    reposo: Math.round(reposo),
    gastoTotal: Math.round(gastoTotal),
    kcal,
    proteina,
    grasa,
    hidratos,
    cambioSemanal,
    limitado,
  };
}

/** Límites razonables de los datos del perfil (validación del formulario). */
export const LIMITES_PERFIL = {
  edad: { min: 14, max: 90 },
  alturaCm: { min: 120, max: 230 },
  pesoKg: { min: 35, max: 250 },
} as const;

/** Porcentaje de las calorías que aporta cada macronutriente (suman ~100). */
export function repartoPct(o: Pick<Objetivos, 'proteina' | 'hidratos' | 'grasa'>): { proteina: number; hidratos: number; grasa: number } {
  const p = o.proteina * 4;
  const h = o.hidratos * 4;
  const g = o.grasa * 9;
  const total = p + h + g;
  if (total <= 0) return { proteina: 0, hidratos: 0, grasa: 0 };
  return {
    proteina: Math.round((p / total) * 100),
    hidratos: Math.round((h / total) * 100),
    grasa: Math.round((g / total) * 100),
  };
}

export type ProgresoPeso =
  | { tipo: 'alcanzado' }
  | { tipo: 'semanas'; semanas: number }
  | { tipo: 'sentido_contrario' }
  | { tipo: 'sin_cambio' };

/**
 * Estimación orientativa del tiempo hasta el peso objetivo con el cambio semanal previsto.
 * Devuelve null si no hay peso objetivo.
 */
export function progresoHaciaPeso(pesoKg: number, pesoObjetivoKg: number | undefined, cambioSemanal: number): ProgresoPeso | null {
  if (pesoObjetivoKg == null || !Number.isFinite(pesoObjetivoKg)) return null;
  const diferencia = pesoObjetivoKg - pesoKg;
  if (Math.abs(diferencia) < 0.5) return { tipo: 'alcanzado' };
  if (Math.abs(cambioSemanal) < 0.05) return { tipo: 'sin_cambio' };
  if (Math.sign(diferencia) !== Math.sign(cambioSemanal)) return { tipo: 'sentido_contrario' };
  return { tipo: 'semanas', semanas: Math.ceil(diferencia / cambioSemanal) };
}
