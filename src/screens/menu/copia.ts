// Utilidades puras de la copia de seguridad.
import type { Estado } from '../../lib/estado.ts';

export function nombreArchivoCopia(fecha = new Date()): string {
  const d = (n: number) => String(n).padStart(2, '0');
  return `copia-entreno-${fecha.getFullYear()}-${d(fecha.getMonth() + 1)}-${d(fecha.getDate())}.json`;
}

export function describirCopia(e: Estado): { entrenos: number; rutinas: number; perfil: boolean; ultimo: string | null } {
  const historial = Array.isArray(e.historial) ? e.historial : [];
  const ultimoMs = historial.reduce((m, s) => (typeof s?.inicio === 'number' && s.inicio > m ? s.inicio : m), 0);
  return {
    entrenos: historial.length,
    rutinas: Array.isArray(e.rutinas) ? e.rutinas.length : 0,
    perfil: !!e.perfilConfigurado,
    ultimo: ultimoMs ? new Date(ultimoMs).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : null,
  };
}

export function mensajeErrorImportar(e: unknown): string {
  if (e instanceof SyntaxError) return 'Ese archivo no es una copia válida: no se puede leer como JSON. Elige el archivo .json que exportaste desde esta app.';
  const texto = e instanceof Error ? e.message : '';
  if (/copia de esta app/i.test(texto)) return 'Ese archivo no es una copia de esta app. Elige el archivo .json que exportaste desde aquí.';
  return 'No se ha podido leer el archivo. Prueba de nuevo o elige otra copia.';
}
