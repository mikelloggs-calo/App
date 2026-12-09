// Movimiento de Entreno: diálogos que entran y salen animados, y reordenación con FLIP.
// Solo se animan transform y opacity; las duraciones salen de los tokens CSS (0 con reduced-motion).
import {
  useCallback, useEffect, useLayoutEffect, useRef, useState,
  type AnimationEvent, type MouseEvent, type RefObject, type SyntheticEvent,
} from 'react';

/** Lee una duración CSS (`--dur`, `--dur-lenta`…) en milisegundos. Sin token, `porDefecto`. */
export function duracionToken(el: Element, token: string, porDefecto: number): number {
  if (typeof getComputedStyle !== 'function') return porDefecto;
  const v = getComputedStyle(el).getPropertyValue(token).trim();
  if (!v) return porDefecto;
  const n = parseFloat(v);
  if (Number.isNaN(n)) return porDefecto;
  return v.endsWith('ms') ? n : v.endsWith('s') ? n * 1000 : n;
}

/** Margen de seguridad si no llega `animationend` (pestaña en segundo plano, animación desactivada…). */
const MARGEN_SALIDA = 450;

/**
 * `<dialog>` modal con entrada y salida animadas.
 * - Se abre con showModal() al montarse (atrapa el foco, Escape, fondo atenuado con ::backdrop).
 * - `cerrar(despues?)` pone la clase `saliendo`, espera a que termine la animación y entonces llama a
 *   `onCerrado` (que desmonta el diálogo) y a `despues`.
 */
export function useDialogoAnimado(onCerrado: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const [saliendo, setSaliendo] = useState(false);
  const pendiente = useRef<(() => void) | null>(null);
  const hecho = useRef(false);
  const alCerrar = useRef(onCerrado);
  useEffect(() => {
    alCerrar.current = onCerrado;
  });

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal?.();
    return () => d?.close?.();
  }, []);

  const terminar = useCallback(() => {
    if (hecho.current) return;
    hecho.current = true;
    const despues = pendiente.current;
    alCerrar.current();
    despues?.();
  }, []);

  useEffect(() => {
    if (!saliendo) return;
    const t = setTimeout(terminar, MARGEN_SALIDA);
    return () => clearTimeout(t);
  }, [saliendo, terminar]);

  const cerrar = useCallback((despues?: () => void) => {
    if (hecho.current) return;
    pendiente.current = despues ?? null;
    const d = ref.current;
    // Sin animación posible (o duraciones a 0): cerramos ya.
    if (!d || duracionToken(d, '--dur', 200) === 0) terminar();
    else setSaliendo(true);
  }, [terminar]);

  const props = {
    ref,
    'data-saliendo': saliendo || undefined,
    // React pasa cancel/close por el árbol de componentes: un diálogo abierto dentro de otro
    // (la ficha de un ejercicio desde el selector) no debe cerrar también al de fuera.
    onCancel: (e: SyntheticEvent<HTMLDialogElement>) => {
      if (e.target !== e.currentTarget) return;
      e.preventDefault();
      cerrar();
    },
    // Si el navegador lo cierra por su cuenta (p. ej. Escape dos veces), sincronizamos el estado.
    onClose: (e: SyntheticEvent<HTMLDialogElement>) => {
      if (e.target === e.currentTarget) terminar();
    },
    onAnimationEnd: (e: AnimationEvent<HTMLDialogElement>) => {
      if (saliendo && e.target === e.currentTarget) terminar();
    },
    // Toque en el fondo atenuado (fuera del recuadro del diálogo) = cerrar.
    onClick: (e: MouseEvent<HTMLDialogElement>) => {
      if (e.target !== e.currentTarget) return;
      const r = e.currentTarget.getBoundingClientRect();
      const fuera = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      if (fuera) cerrar();
    },
  };
  return { props, cerrar, saliendo };
}

/** Desplazamiento vertical de cada elemento entre dos medidas (solo los que siguen y se han movido). */
export function desplazamientos(antes: Map<string, number>, ahora: Map<string, number>): Map<string, number> {
  const r = new Map<string, number>();
  for (const [clave, y] of ahora) {
    const prev = antes.get(clave);
    if (prev != null && prev !== y) r.set(clave, prev - y);
  }
  return r;
}

/**
 * Reordenación animada (FLIP): los hijos directos de `lista` con `data-flip="clave"` se deslizan
 * desde su posición anterior a la nueva. Mide con offsetTop (no le afecta el scroll).
 */
export function useFlip(lista: RefObject<HTMLElement | null>) {
  const previas = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const el = lista.current;
    if (!el) {
      previas.current = new Map();
      return;
    }
    const hijos = [...el.querySelectorAll<HTMLElement>(':scope > [data-flip]')];
    const ahora = new Map(hijos.map((h) => [h.dataset.flip!, h.offsetTop] as const));
    const mover = desplazamientos(previas.current, ahora);
    previas.current = ahora;
    if (mover.size === 0 || typeof el.animate !== 'function') return;
    const dur = duracionToken(el, '--dur-lenta', 320);
    if (dur === 0) return;
    for (const h of hijos) {
      const dy = mover.get(h.dataset.flip!);
      if (!dy) continue;
      h.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], {
        duration: dur,
        easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
      });
    }
  });
}
