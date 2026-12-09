import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Icono } from '../../../components/comunes.tsx';
import { fase, formas, type Forma, type MusculoFigura, type Variante } from './figura.ts';

/** Segundos de una repetición si la variante no dice otra cosa. */
const RITMO = 2.6;

const n = (x: number) => String(Math.round(x * 10) / 10);

const SVG = 'http://www.w3.org/2000/svg';
const ETIQUETA = { linea: 'line', circulo: 'circle', rect: 'rect', poli: 'polygon' } as const;

/** Atributos de cada forma (solo números y nombres de capa fijos). */
function atributos(f: Forma): Record<string, string> {
  if (f.t === 'linea') {
    return { x1: n(f.a[0]), y1: n(f.a[1]), x2: n(f.b[0]), y2: n(f.b[1]), 'stroke-width': String(f.w) };
  }
  if (f.t === 'circulo') return { cx: n(f.p[0]), cy: n(f.p[1]), r: String(f.r) };
  if (f.t === 'poli') return { points: f.p.map((q) => `${n(q[0])},${n(q[1])}`).join(' ') };
  return { x: n(f.x), y: n(f.y), width: n(f.w), height: n(f.h), rx: String(f.r ?? 0) };
}

/**
 * Pinta las formas en el grupo SVG. Sin innerHTML (la CSP exige Trusted Types): crea los
 * elementos la primera vez y en cada fotograma solo cambia sus atributos.
 */
function pintar(g: SVGGElement, fs: Forma[]) {
  const hijos = g.children;
  const iguales = hijos.length === fs.length && fs.every((f, i) => hijos[i].tagName === ETIQUETA[f.t]);
  if (!iguales) {
    g.replaceChildren(...fs.map((f) => {
      const el = document.createElementNS(SVG, ETIQUETA[f.t]);
      el.setAttribute('class', `d-${f.c}`);
      if (f.t === 'linea') {
        el.setAttribute('stroke', 'currentColor');
        el.setAttribute('stroke-linecap', 'round');
      } else {
        el.setAttribute('fill', 'currentColor');
      }
      return el;
    }));
  }
  fs.forEach((f, i) => {
    for (const [k, v] of Object.entries(atributos(f))) hijos[i].setAttribute(k, v);
  });
}

const CONSULTA = '(prefers-reduced-motion: reduce)';

export function useMenosMovimiento(): boolean {
  const [reducir, setReducir] = useState(() => typeof matchMedia === 'function' && matchMedia(CONSULTA).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const consulta = matchMedia(CONSULTA);
    const cambio = () => setReducir(consulta.matches);
    consulta.addEventListener?.('change', cambio);
    return () => consulta.removeEventListener?.('change', cambio);
  }, []);
  return reducir;
}

const NINGUNO: MusculoFigura[] = [];

function Lienzo({ variante, s, activos, etiqueta, grupo }: {
  variante: Variante;
  s: number;
  activos: MusculoFigura[];
  etiqueta?: string;
  grupo?: RefObject<SVGGElement | null>;
}) {
  const propio = useRef<SVGGElement>(null);
  const ref = grupo ?? propio;
  useLayoutEffect(() => {
    if (ref.current) pintar(ref.current, formas(variante, s, activos));
  }, [ref, variante, s, activos]);
  return (
    <svg viewBox="0 0 200 200" className="demo-lienzo" role={etiqueta ? 'img' : undefined} aria-label={etiqueta}
      aria-hidden={etiqueta ? undefined : true}>
      <g ref={ref} />
    </svg>
  );
}

/**
 * Figura animada que repite el movimiento del ejercicio (ida y vuelta). Con «reducir movimiento»
 * muestra la postura inicial y la final quietas, una al lado de la otra.
 */
export function Demostracion({ variante, nombre, activos = NINGUNO, mini = false }: {
  variante: Variante;
  nombre: string;
  /** Músculos que se iluminan (los que trabaja el ejercicio o moviliza el estiramiento). */
  activos?: MusculoFigura[];
  /** Versión pequeña para listas (calentamiento). */
  mini?: boolean;
}) {
  const reducir = useMenosMovimiento();
  const [pausa, setPausa] = useState(false);
  const grupo = useRef<SVGGElement>(null);
  /** Punto del ciclo (0–1) donde se quedó, para seguir desde ahí al reanudar. */
  const u = useRef(0);

  useEffect(() => {
    if (reducir || pausa) return;
    const duracion = (variante.ritmo ?? RITMO) * 1000;
    const inicio = performance.now() - u.current * duracion;
    let id = 0;
    const paso = (t: number) => {
      u.current = ((t - inicio) % duracion) / duracion;
      if (grupo.current) pintar(grupo.current, formas(variante, fase(u.current, variante), activos));
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [variante, reducir, pausa, activos]);

  if (reducir) {
    return (
      <div className={`demo demo-quieta${mini ? ' demo-mini' : ''}`}>
        <figure>
          <Lienzo variante={variante} activos={activos} s={0} etiqueta={`${nombre}: postura inicial`} />
          <figcaption>Inicio</figcaption>
        </figure>
        <figure>
          <Lienzo variante={variante} activos={activos} s={1} etiqueta={`${nombre}: postura final`} />
          <figcaption>Final</figcaption>
        </figure>
      </div>
    );
  }

  return (
    <div className={`demo${mini ? ' demo-mini' : ''}`}>
      <Lienzo variante={variante} activos={activos} s={fase(u.current, variante)} etiqueta={`Animación de ${nombre}`} grupo={grupo} />
      <button type="button" className="icono-boton demo-pausa" aria-pressed={pausa}
        aria-label={pausa ? 'Reanudar animación' : 'Pausar animación'} onClick={() => setPausa((p) => !p)}>
        <Icono nombre={pausa ? 'play' : 'pausa'} tam={18} />
      </button>
    </div>
  );
}
