// Ventanas modales de la app: la hoja que sube desde abajo (y se arrastra para cerrarla) y el
// diálogo centrado. Todo son transiciones y un muelle: se pueden interrumpir en cualquier momento.
import { useCallback, useEffect, useRef, type MouseEvent, type ReactNode, type RefObject, type SyntheticEvent } from 'react';
import { asentado, debeCerrar, goma, pasoMuelle, velocidad, type EstadoMuelle } from '../lib/muelle.ts';
import './hoja.css';

/** Por si no llega `transitionend` (pestaña en segundo plano…). */
const MARGEN_SALIDA = 450;
/** Elementos con su propio gesto: arrastrarlos no mueve la hoja. */
const CON_GESTO_PROPIO = 'input, textarea, select, .demo-lienzo';

export interface ControlModal {
  dialogo: RefObject<HTMLDialogElement | null>;
  panel: RefObject<HTMLDivElement | null>;
  velo: RefObject<HTMLDivElement | null>;
  /** Cierra con animación; `despues` se llama cuando ya no se ve. */
  cerrar: (despues?: () => void) => void;
  terminar: () => void;
  /** Vuelve a abrirla si se estaba cerrando (el dedo la ha atrapado). */
  reabrir: () => void;
}

/**
 * `<dialog>` modal: se abre con showModal() al montarse (atrapa el foco, Escape) y `data-abierta`
 * dispara la entrada. Al terminar de cerrarse llama a `onCerrado`, que lo desmonta.
 */
export function useModal(onCerrado: () => void): ControlModal {
  const dialogo = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const velo = useRef<HTMLDivElement>(null);
  const pendiente = useRef<(() => void) | undefined>(undefined);
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hecho = useRef(false);
  const alCerrar = useRef(onCerrado);
  useEffect(() => {
    alCerrar.current = onCerrado;
  });

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (!d.open) d.showModal?.();
    void panel.current?.offsetHeight; // fija la posición de partida antes de abrir
    d.dataset.abierta = '';
    return () => {
      clearTimeout(reloj.current);
      d.close?.();
    };
  }, []);

  const terminar = useCallback(() => {
    if (hecho.current) return;
    hecho.current = true;
    clearTimeout(reloj.current);
    alCerrar.current();
    pendiente.current?.();
  }, []);

  const cerrar = useCallback((despues?: () => void) => {
    const d = dialogo.current;
    if (hecho.current) return;
    if (despues) pendiente.current = despues;
    if (!d) return terminar();
    delete d.dataset.abierta;
    clearTimeout(reloj.current);
    reloj.current = setTimeout(terminar, MARGEN_SALIDA);
  }, [terminar]);

  const reabrir = useCallback(() => {
    clearTimeout(reloj.current);
    pendiente.current = undefined;
    if (dialogo.current) dialogo.current.dataset.abierta = '';
  }, []);

  return { dialogo, panel, velo, cerrar, terminar, reabrir };
}

/** Marco común: velo que oscurece el fondo y panel con el contenido. */
export function Modal({ control, tipo = 'hoja', className = '', children, ...aria }: {
  control: ControlModal;
  /** `hoja` sube desde abajo y se arrastra; `alerta` es un diálogo pequeño y centrado. */
  tipo?: 'hoja' | 'alerta';
  className?: string;
  'aria-labelledby': string;
  'aria-describedby'?: string;
  children: ReactNode;
}) {
  const { dialogo, panel, velo, cerrar, terminar } = control;
  useArrastre(control, tipo === 'hoja');
  return (
    <dialog {...aria} ref={dialogo} className={`modal ${tipo} ${className}`}
      // React pasa cancel/close por el árbol de componentes: un diálogo abierto dentro de otro
      // (la ficha de un ejercicio desde el selector) no debe cerrar también al de fuera.
      onCancel={(e: SyntheticEvent<HTMLDialogElement>) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        cerrar();
      }}
      onClose={(e: SyntheticEvent<HTMLDialogElement>) => {
        // Solo si de verdad está cerrado (en desarrollo, StrictMode lo cierra y lo vuelve a abrir).
        if (e.target === e.currentTarget && !e.currentTarget.open) terminar();
      }}
      onClick={(e: MouseEvent<HTMLDialogElement>) => {
        if (e.target === dialogo.current) cerrar();
      }}>
      <div ref={velo} className="modal-velo" onClick={() => cerrar()} />
      <div ref={panel} className="modal-panel"
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && dialogo.current?.dataset.abierta == null) terminar();
        }}>
        {tipo === 'hoja' && <span className="hoja-asa" aria-hidden="true" />}
        {children}
      </div>
    </dialog>
  );
}

/** Cabecera estándar de una hoja: título y botón de cerrar. */
export function TituloHoja({ id, children, onCerrar }: { id: string; children: ReactNode; onCerrar: () => void }) {
  return (
    <div className="fila hoja-fila-titulo">
      <h2 id={id} className="hoja-titulo">{children}</h2>
      <button type="button" className="hoja-cerrar" aria-label="Cerrar" onClick={onCerrar}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
          <path d="M5 5l14 14M19 5 5 19" />
        </svg>
      </button>
    </div>
  );
}

/**
 * Arrastrar la hoja hacia abajo para cerrarla. Mientras el dedo está puesto la hoja lo sigue 1:1;
 * al soltar, un muelle la lleva a su sitio (o fuera) con la velocidad que llevaba. Desde el
 * contenido solo se arrastra si está arriba del todo: si no, el gesto es scroll.
 */
function useArrastre({ dialogo, panel, velo, terminar, reabrir }: ControlModal, activo: boolean) {
  useEffect(() => {
    const d = dialogo.current;
    const p = panel.current;
    const f = velo.current;
    if (!activo || !d || !p || !f) return;
    let fase: 'nada' | 'duda' | 'arrastra' = 'nada';
    let x0 = 0;
    let y0 = 0;
    let base = 0;
    let y = 0;
    let alto = 1;
    let cuerpo: HTMLElement | null = null;
    let muestras: { t: number; y: number }[] = [];
    let cuadro = 0;

    const pintar = (v: number) => {
      y = v;
      p.style.transform = `translateY(${v}px)`;
      f.style.opacity = String(Math.max(0, Math.min(1, 1 - v / alto)));
    };
    /** Deja de mandar el gesto: vuelve a mandar el CSS (que parte de donde está). */
    const soltarEstilos = () => {
      for (const el of [p, f]) {
        el.style.transition = '';
        el.style.transform = '';
        el.style.opacity = '';
      }
    };
    const aMuelle = (objetivo: number, v: number) => {
      const cierra = objetivo > 0;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        soltarEstilos();
        if (cierra) terminar();
        return;
      }
      let e: EstadoMuelle = { x: y, v: v * 1000 };
      let antes = performance.now();
      const seguir = (ahora: number) => {
        e = pasoMuelle(e, objetivo, Math.min(0.032, Math.max(0.001, (ahora - antes) / 1000)), 0.34, cierra ? 0 : 0.12);
        antes = ahora;
        if (cierra ? e.x >= objetivo - 1 : asentado(e, objetivo)) {
          cuadro = 0;
          if (cierra) terminar();
          else soltarEstilos();
          return;
        }
        pintar(e.x);
        cuadro = requestAnimationFrame(seguir);
      };
      cuadro = requestAnimationFrame(seguir);
    };

    const empieza = (e: TouchEvent) => {
      const t = e.target as HTMLElement;
      // Un diálogo abierto dentro de este recibe sus propios gestos.
      if (e.touches.length !== 1 || t.closest('dialog') !== d || !p.contains(t) || t.closest(CON_GESTO_PROPIO)) {
        fase = 'nada';
        return;
      }
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
      alto = p.offsetHeight || 1;
      cuerpo = t.closest('.hoja-cuerpo');
      base = new DOMMatrixReadOnly(getComputedStyle(p).transform).m42;
      muestras = [{ t: e.timeStamp, y: y0 }];
      fase = 'duda';
      if (base > 1) atrapar(); // iba en marcha: la para el dedo
    };
    const atrapar = () => {
      cancelAnimationFrame(cuadro);
      cuadro = 0;
      p.style.transition = 'none';
      f.style.transition = 'none';
      pintar(base);
      reabrir();
      fase = 'arrastra';
    };
    const mueve = (e: TouchEvent) => {
      if (fase === 'nada') return;
      const dx = e.touches[0].clientX - x0;
      const dy = e.touches[0].clientY - y0;
      if (fase === 'duda') {
        if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
        const scroll = cuerpo && (dy < 0 || cuerpo.scrollTop > 0);
        if (Math.abs(dx) > Math.abs(dy) || scroll || !e.cancelable) {
          fase = 'nada';
          return;
        }
        atrapar();
      }
      if (e.cancelable) e.preventDefault();
      const destino = base + dy;
      pintar(destino < 0 ? -goma(-destino) : destino);
      muestras.push({ t: e.timeStamp, y: e.touches[0].clientY });
      if (muestras.length > 12) muestras.shift();
    };
    const acaba = (e: TouchEvent) => {
      if (fase !== 'arrastra') {
        fase = 'nada';
        return;
      }
      fase = 'nada';
      // Si el dedo se quedó quieto antes de soltar, no hay impulso.
      const ultima = muestras[muestras.length - 1];
      const v = e.timeStamp - ultima.t > 80 ? 0 : velocidad(muestras);
      if (e.type === 'touchend' && debeCerrar(y, alto, v)) aMuelle(alto, Math.max(0.6, v));
      else aMuelle(0, v);
    };
    d.addEventListener('touchstart', empieza, { passive: true });
    d.addEventListener('touchmove', mueve, { passive: false });
    d.addEventListener('touchend', acaba);
    d.addEventListener('touchcancel', acaba);
    return () => {
      cancelAnimationFrame(cuadro);
      d.removeEventListener('touchstart', empieza);
      d.removeEventListener('touchmove', mueve);
      d.removeEventListener('touchend', acaba);
      d.removeEventListener('touchcancel', acaba);
    };
  }, [activo, dialogo, panel, velo, terminar, reabrir]);
}
