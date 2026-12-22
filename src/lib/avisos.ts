// Avisos breves (toasts) con «Deshacer». Uno a la vez: el nuevo sustituye al anterior.

export interface Aviso {
  id: number;
  texto: string;
  /** Vuelve atrás lo que se acaba de hacer. */
  deshacer?: () => void;
}

let actual: Aviso | null = null;
let siguiente = 1;
const oyentes = new Set<() => void>();
const emitir = () => oyentes.forEach((o) => o());

export function avisar(texto: string, deshacer?: () => void): void {
  actual = { id: siguiente++, texto, deshacer };
  emitir();
}

/** Quita el aviso `id` (o el que haya). Si ya hay otro más nuevo, no lo toca. */
export function quitarAviso(id?: number): void {
  if (!actual || (id != null && actual.id !== id)) return;
  actual = null;
  emitir();
}

export const avisoActual = () => actual;
export const suscribirAvisos = (o: () => void) => {
  oyentes.add(o);
  return () => void oyentes.delete(o);
};
