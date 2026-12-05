// Utilidades puras de la copia de seguridad.
import type { Estado } from '../../lib/estado.ts';
import { ErrorCopia, TAMANO_MAXIMO_COPIA, leerCopia } from '../../lib/seguridad.ts';

export function nombreArchivoCopia(fecha = new Date()): string {
  const d = (n: number) => String(n).padStart(2, '0');
  return `copia-entreno-${fecha.getFullYear()}-${d(fecha.getMonth() + 1)}-${d(fecha.getDate())}.json`;
}

/**
 * Lee un archivo de copia elegido por el usuario. Comprueba el tamaño ANTES de leerlo (un
 * archivo enorme bloquearía la app) y lo valida. Lanza ErrorCopia o SyntaxError: pásalos a
 * `mensajeErrorImportar`. El resultado se restaura con `importarCopia` (estado.ts), que vuelve
 * a sanearlo y lo completa con el estado inicial.
 */
export async function leerArchivoCopia(archivo: Pick<File, 'size' | 'text'>): Promise<string> {
  if (archivo.size > TAMANO_MAXIMO_COPIA) throw new ErrorCopia('grande');
  if (archivo.size === 0) throw new ErrorCopia('formato');
  const texto = await archivo.text();
  leerCopia(texto); // valida tamaño real, JSON y formato
  return texto;
}

/** Resumen de una copia o del estado actual. Tolera datos incompletos (no recorre más de lo necesario). */
export function describirCopia(e: Partial<Estado>): { entrenos: number; rutinas: number; perfil: boolean; ultimo: string | null } {
  const historial = Array.isArray(e.historial) ? e.historial : [];
  const ultimoMs = historial.reduce((m, s) => (typeof s?.inicio === 'number' && Number.isFinite(s.inicio) && s.inicio > m ? s.inicio : m), 0);
  return {
    entrenos: historial.length,
    rutinas: Array.isArray(e.rutinas) ? e.rutinas.length : 0,
    perfil: e.perfilConfigurado === true,
    ultimo: ultimoMs ? new Date(ultimoMs).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : null,
  };
}

export function mensajeErrorImportar(e: unknown): string {
  if (e instanceof SyntaxError) return 'Ese archivo no es una copia válida: no se puede leer como JSON. Elige el archivo .json que exportaste desde esta app.';
  if (e instanceof ErrorCopia && e.motivo === 'grande') {
    return `Ese archivo es demasiado grande para ser una copia de esta app (más de ${Math.round(TAMANO_MAXIMO_COPIA / 1024 / 1024)} MB). Elige el archivo .json que exportaste desde aquí.`;
  }
  const texto = e instanceof Error ? e.message : '';
  if (e instanceof ErrorCopia || /copia de esta app/i.test(texto)) return 'Ese archivo no es una copia de esta app. Elige el archivo .json que exportaste desde aquí.';
  return 'No se ha podido leer el archivo. Prueba de nuevo o elige otra copia.';
}
