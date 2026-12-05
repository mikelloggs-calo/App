// Textos y aspecto de la pestaña Comidas (sin React, para poder probarlos).
import { INGREDIENTES_POR_ID } from '../../data/ingredientes.ts';
import { MOMENTOS, type Momento } from '../../data/recetas.ts';
import { ESTILOS, type Perfil } from '../../lib/nutricion.ts';

export const NOMBRE_MOMENTO = Object.fromEntries(MOMENTOS.map((m) => [m.id, m.nombre])) as Record<Momento, string>;

/** Icono de cada momento del día (los colores van en comidas.css, con data-momento). */
export const ICONO_MOMENTO: Record<Momento, string> = {
  desayuno: 'sol',
  comida: 'comidas',
  merienda: 'reloj',
  cena: 'luna',
};

/** "el desayuno", "la comida"… */
export const conArticulo = (m: Momento) => (m === 'desayuno' ? 'el ' : 'la ') + NOMBRE_MOMENTO[m].toLowerCase();

export const personas = (n: number) => (n === 1 ? '1 persona' : `${n} personas`);

/** "a, b y c" */
export function enumerar(nombres: string[]): string {
  if (nombres.length <= 1) return nombres[0] ?? '';
  return `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`;
}

/** "Cocina mediterránea · 4 comidas al día · para 2 personas · sin atún y huevos" */
export function resumenPreferencias(p: Perfil): string {
  const partes = [`Cocina ${ESTILOS[p.estilo].nombre.toLowerCase()}`, `${p.comidasDia} comidas al día`, `para ${personas(p.raciones)}`];
  if (p.evitar.length) partes.push(`sin ${enumerar(p.evitar.map((id) => (INGREDIENTES_POR_ID[id]?.nombre ?? id).toLowerCase()))}`);
  return partes.join(' · ');
}

/** Hacia dónde se desliza el día nuevo: 1 si avanza (entra por la derecha), -1 si retrocede. */
export const direccionDia = (anterior: number, nuevo: number): -1 | 0 | 1 => (nuevo > anterior ? 1 : nuevo < anterior ? -1 : 0);

/** Lunes de la semana de `hoy` a las 00:00 (hora local). */
export function lunesDe(hoy: Date): Date {
  const lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  lunes.setDate(lunes.getDate() - ((hoy.getDay() + 6) % 7));
  return lunes;
}
