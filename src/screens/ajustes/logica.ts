// Lógica de la página de Ajustes (sin React, para poder probarla).
import { CADENAS_DISPONIBLES, type Estado } from '../../lib/estado.ts';
import type { IndicePrecios } from '../../lib/precio.ts';

type Cadenas = Pick<Estado, 'cadenasActivas' | 'cadena'>;

const orden = (ids: string[]) =>
  CADENAS_DISPONIBLES.map((c) => c.id).filter((id) => ids.includes(id));

/** ¿Se puede desactivar? Siempre tiene que quedar al menos un supermercado activo. */
export function puedeDesactivar(e: Cadenas, id: string): boolean {
  return !e.cadenasActivas.includes(id) || e.cadenasActivas.length > 1;
}

/**
 * Activa o desactiva un supermercado. Si se desactiva el principal, pasa a serlo el primero
 * que siga activo. Devuelve null si no se puede (es el último activo).
 */
export function alternarCadena(e: Cadenas, id: string): Partial<Estado> | null {
  if (!CADENAS_DISPONIBLES.some((c) => c.id === id)) return null;
  if (!e.cadenasActivas.includes(id)) return { cadenasActivas: orden([...e.cadenasActivas, id]) };
  if (!puedeDesactivar(e, id)) return null;
  const cadenasActivas = orden(e.cadenasActivas.filter((c) => c !== id));
  return e.cadena === id ? { cadenasActivas, cadena: cadenasActivas[0] } : { cadenasActivas };
}

/** Elige el supermercado principal (solo entre los activos). */
export function elegirPrincipal(e: Cadenas, id: string): Partial<Estado> | null {
  return e.cadenasActivas.includes(id) && e.cadena !== id ? { cadena: id } : null;
}

/** Bytes que se descargan con las cadenas activas (comprimidos, como viajan por la red). */
export function tamanoDescarga(indice: IndicePrecios, activas: string[]): { activas: number; total: number } {
  const peso = (c: IndicePrecios['cadenas'][number]) => c.gzip || c.bytes;
  return {
    activas: indice.cadenas.filter((c) => activas.includes(c.id)).reduce((s, c) => s + peso(c), 0),
    total: indice.cadenas.reduce((s, c) => s + peso(c), 0),
  };
}

/** "6 KB", "1,4 KB", "850 B". */
export function textoTamano(bytes: number): string {
  if (bytes < 1000) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  return `${kb.toLocaleString('es-ES', { maximumFractionDigits: kb < 10 ? 1 : 0 })} KB`;
}
