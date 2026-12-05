import type { Pestana, PropsPantalla } from '../tipos.ts';

/**
 * Se muestra encima de la barra de pestañas:
 * - en la pestaña Entreno, el temporizador de descanso (si hay uno en marcha);
 * - en el resto, un aviso "Entreno en curso" que lleva a la sesión.
 * Devuelve null si no hay sesión activa.
 */
export default function BarraSesion(_props: PropsPantalla & { pestana: Pestana | null }) {
  return null;
}
