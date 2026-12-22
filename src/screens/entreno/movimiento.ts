// Movimiento de Entreno: reordenación de listas con FLIP.
// Solo se animan transform y opacity; las duraciones salen de los tokens CSS (0 con reduced-motion).
import { useLayoutEffect, useRef, type RefObject } from 'react';

/** Lee una duración CSS (`--dur`, `--dur-lenta`…) en milisegundos. Sin token, `porDefecto`. */
export function duracionToken(el: Element, token: string, porDefecto: number): number {
  if (typeof getComputedStyle !== 'function') return porDefecto;
  const v = getComputedStyle(el).getPropertyValue(token).trim();
  if (!v) return porDefecto;
  const n = parseFloat(v);
  if (Number.isNaN(n)) return porDefecto;
  return v.endsWith('ms') ? n : v.endsWith('s') ? n * 1000 : n;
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
      // Si aún se estaba moviendo, sigue desde donde se ve (no desde su sitio): sin saltos.
      const viva = h.getAnimations?.().find((a) => a.id === 'flip');
      const resto = viva ? new DOMMatrixReadOnly(getComputedStyle(h).transform).m42 : 0;
      const dy = (mover.get(h.dataset.flip!) ?? 0) + resto;
      if (!dy) continue;
      viva?.cancel();
      h.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], {
        id: 'flip',
        duration: dur,
        easing: 'cubic-bezier(0.77, 0, 0.175, 1)',
      });
    }
  });
}
