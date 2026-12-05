// Lógica pura del formulario de preferencias.
import { INGREDIENTES, type Ingrediente, type Seccion } from '../../data/ingredientes.ts';
import type { Momento } from '../../data/recetas.ts';
import { momentosDelDia, recetasPermitidas } from '../../lib/plan.ts';
import type { Tema } from '../../lib/estado.ts';
import { ESTILOS, normalizarPerfil, RACIONES_MAX, RACIONES_MIN, type Estilo, type Perfil } from '../../lib/nutricion.ts';

/** Borrador sin guardar (sessionStorage): sobrevive a un toque accidental en la barra de pestañas. */
export const CLAVE_BORRADOR = 'app-entreno-compra-v1:borrador-perfil';

/** Lo que el usuario está editando (el nombre como texto libre). */
export interface Borrador {
  nombre: string;
  estilo: Estilo;
  comidasDia: 3 | 4;
  raciones: number;
  evitar: string[];
}

export function perfilABorrador(p: Perfil): Borrador {
  const n = normalizarPerfil(p);
  return { nombre: n.nombre ?? '', estilo: n.estilo, comidasDia: n.comidasDia, raciones: n.raciones, evitar: [...n.evitar] };
}

export function borradorAPerfil(b: Borrador): Perfil {
  return normalizarPerfil(b);
}

/** Lee un borrador guardado; null si no tiene la forma esperada. */
export function leerBorrador(crudo: unknown): Borrador | null {
  if (typeof crudo !== 'object' || crudo === null || !('evitar' in crudo) || !('raciones' in crudo)) return null;
  return perfilABorrador(normalizarPerfil(crudo));
}

export function limitarRaciones(n: number): number {
  return Math.min(RACIONES_MAX, Math.max(RACIONES_MIN, Math.round(n)));
}

/** Cambia la presencia de un ingrediente en la lista de "evitar". */
export function alternarEvitar(evitar: string[], id: string): string[] {
  return evitar.includes(id) ? evitar.filter((x) => x !== id) : [...evitar, id];
}

const mismoConjunto = (a: string[], b: string[]) => {
  const sa = new Set(a);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((x) => sb.has(x));
};

/** ¿Hay que generar un plan de comidas nuevo al pasar de `antes` a `despues`? */
export function cambiaPlan(antes: Perfil, despues: Perfil): boolean {
  return antes.estilo !== despues.estilo || antes.comidasDia !== despues.comidasDia || !mismoConjunto(antes.evitar, despues.evitar);
}

/** ¿Hay diferencias entre lo editado y lo guardado? */
export function hayCambios(b: Borrador, guardado: Perfil): boolean {
  const a = borradorAPerfil(b);
  const g = normalizarPerfil(guardado);
  return (a.nombre ?? '') !== (g.nombre ?? '') || a.raciones !== g.raciones || cambiaPlan(g, a);
}

const ORDEN_SECCIONES: Seccion[] = ['Fruta y verdura', 'Carne y pescado', 'Lácteos y huevos', 'Despensa', 'Panadería', 'Congelados'];

/** Ingredientes agrupados por sección del súper, en orden alfabético dentro de cada una. */
export function ingredientesPorSeccion(lista: Ingrediente[] = INGREDIENTES): { seccion: Seccion; ingredientes: Ingrediente[] }[] {
  const grupos = new Map<Seccion, Ingrediente[]>();
  for (const i of lista) grupos.set(i.seccion, [...(grupos.get(i.seccion) ?? []), i]);
  const secciones = [...grupos.keys()].sort((x, y) => {
    const ix = ORDEN_SECCIONES.indexOf(x);
    const iy = ORDEN_SECCIONES.indexOf(y);
    return (ix < 0 ? 99 : ix) - (iy < 0 ? 99 : iy);
  });
  return secciones.map((seccion) => ({
    seccion,
    ingredientes: [...grupos.get(seccion)!].sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')),
  }));
}

/** Momentos del día que se quedarían sin ninguna receta con estas preferencias. */
export function momentosSinRecetas(estilo: Estilo, comidasDia: 3 | 4, evitar: string[]): Momento[] {
  const fuera = new Set(evitar);
  return momentosDelDia(comidasDia).filter(
    (m) => !recetasPermitidas(m, estilo).some((r) => r.ingredientes.every(([id]) => !fuera.has(id))),
  );
}

// ---- Textos de detalle de las filas del menú ----

/** "1 persona", "2 personas"… */
export function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

const NOMBRE_TEMA: Record<Tema, string> = { sistema: 'Automático', claro: 'Claro', oscuro: 'Oscuro' };

/** Detalle de la fila de Ajustes, p. ej. "Oscuro · 3 supermercados". */
export function detalleAjustes(tema: Tema, cadenasActivas: string[]): string {
  const n = new Set(cadenasActivas).size;
  return `${NOMBRE_TEMA[tema] ?? NOMBRE_TEMA.sistema} · ${plural(n, 'supermercado', 'supermercados')}`;
}

/** Resumen corto de las preferencias guardadas, en dos líneas. */
export function detallePerfil(p: Perfil, evitados = p.evitar.length): [string, string] {
  const n = normalizarPerfil(p);
  return [
    `${ESTILOS[n.estilo].nombre} · ${n.comidasDia} comidas al día`,
    `${plural(n.raciones, 'persona', 'personas')} · ${evitados === 0 ? 'nada que evitar' : plural(evitados, 'alimento a evitar', 'alimentos a evitar')}`,
  ];
}

/** Detalle de Rutinas y semana, p. ej. "4 rutinas · 4 días de entreno". */
export function detalleRutinas(rutinas: number, semana: (string | null)[]): string {
  const dias = semana.filter(Boolean).length;
  return `${plural(rutinas, 'rutina', 'rutinas')} · ${dias === 0 ? 'sin días de entreno' : plural(dias, 'día de entreno', 'días de entreno')}`;
}

/** Detalle del panel de progreso según lo que haya registrado. */
export function detalleProgreso(entrenos: number): string {
  return entrenos === 0 ? 'Marcas, volumen y comparativas' : plural(entrenos, 'entreno registrado', 'entrenos registrados');
}

/** Texto del contador de alimentos marcados. */
export function textoMarcados(n: number): string {
  return n === 0 ? 'Ninguno marcado' : n === 1 ? '1 marcado' : `${n} marcados`;
}
