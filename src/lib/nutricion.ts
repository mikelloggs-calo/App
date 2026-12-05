// Preferencias de alimentación del usuario.
//
// A propósito, la app no cuenta calorías ni nutrientes ni pide datos corporales: se centra en
// planificar comidas variadas y en la compra. Solo guarda preferencias.

export type Estilo = 'omnivora' | 'mediterranea' | 'vegetariana';

export interface Perfil {
  /** Opcional: cómo quieres que te llame la app. */
  nombre?: string;
  estilo: Estilo;
  comidasDia: 3 | 4;
  /** Cuántas personas comen (1–6): multiplica las cantidades de la compra. */
  raciones: number;
  /** Ids de ingredientes (src/data/ingredientes.ts) que prefieres evitar. */
  evitar: string[];
}

export const RACIONES_MIN = 1;
export const RACIONES_MAX = 6;

export const PERFIL_INICIAL: Perfil = {
  estilo: 'omnivora',
  comidasDia: 4,
  raciones: 1,
  evitar: [],
};

export const ESTILOS: Record<Estilo, { nombre: string; descripcion: string }> = {
  omnivora: { nombre: 'Omnívora', descripcion: 'De todo: carne, pescado, huevos, lácteos y legumbres.' },
  mediterranea: { nombre: 'Mediterránea', descripcion: 'Más pescado, legumbres, verdura y aceite de oliva; poca carne roja.' },
  vegetariana: { nombre: 'Vegetariana', descripcion: 'Sin carne ni pescado; con huevos y lácteos.' },
};

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * Convierte un perfil guardado (también los antiguos, con datos corporales) al formato actual.
 * Descarta cualquier campo que no sea una preferencia y corrige valores fuera de rango.
 */
export function normalizarPerfil(p: unknown): Perfil {
  const o = esObjeto(p) ? p : {};
  const estilo: Estilo = typeof o.estilo === 'string' && o.estilo in ESTILOS ? (o.estilo as Estilo) : PERFIL_INICIAL.estilo;
  const comidasDia: 3 | 4 = o.comidasDia === 3 || o.comidasDia === 4 ? o.comidasDia : PERFIL_INICIAL.comidasDia;
  const r = typeof o.raciones === 'number' && Number.isFinite(o.raciones) ? Math.round(o.raciones) : PERFIL_INICIAL.raciones;
  const raciones = Math.min(RACIONES_MAX, Math.max(RACIONES_MIN, r));
  const evitar = Array.isArray(o.evitar)
    ? [...new Set(o.evitar.filter((x): x is string => typeof x === 'string' && x.length > 0))]
    : [];
  const perfil: Perfil = { estilo, comidasDia, raciones, evitar };
  const nombre = typeof o.nombre === 'string' ? o.nombre.trim().slice(0, 40) : '';
  if (nombre) perfil.nombre = nombre;
  return perfil;
}
