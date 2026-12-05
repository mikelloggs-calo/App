// Gráficas propias (HTML + SVG) de la página Progreso: línea, columnas y barras horizontales.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { escala, etiquetasVisibles, franja, posicionesX } from './datos.ts';
import './progreso.css';

/** Ancho en px de un elemento (para decidir qué etiquetas del eje X caben). */
function useAncho<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [ancho, setAncho] = useState(280);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setAncho(el.clientWidth || 280);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setAncho(el.clientWidth || 280));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, ancho];
}

/** Flechas, Inicio y Fin mueven la selección entre puntos/barras (un solo tabulador para todo el grupo). */
function teclasSeleccion(n: number, sel: number, onSel: (i: number) => void) {
  return (e: KeyboardEvent<HTMLElement>) => {
    let sig = sel;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') sig = Math.min(n - 1, sel + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') sig = Math.max(0, sel - 1);
    else if (e.key === 'Home') sig = 0;
    else if (e.key === 'End') sig = n - 1;
    else return;
    e.preventDefault();
    onSel(sig);
    e.currentTarget.querySelector<HTMLElement>(`[data-i="${sig}"]`)?.focus();
  };
}

function Guias({ valores, pos, formato }: { valores: number[]; pos: (v: number) => number; formato: (v: number) => string }) {
  return (
    <div aria-hidden="true">
      {valores.map((v) => (
        <div key={v} className="guia" style={{ top: `${(1 - pos(v)) * 100}%` }}>
          <span className="num">{formato(v)}</span>
        </div>
      ))}
    </div>
  );
}

function EjeX({ posiciones, textos, anchoRef, ancho, centrar = false }: {
  posiciones: number[]; textos: string[]; anchoRef: RefObject<HTMLDivElement | null>; ancho: number;
  /** Siempre centradas bajo su marca (columnas); si no, las de los extremos se alinean al borde. */
  centrar?: boolean;
}) {
  const visibles = etiquetasVisibles(posiciones, ancho, 50);
  return (
    <div className="pg-eje-x" ref={anchoRef} aria-hidden="true">
      {visibles.map((i) => {
        const px = posiciones[i] * ancho;
        const alinear = centrar ? '' : px < 25 ? 'izq' : px > ancho - 25 ? 'der' : '';
        return (
          <span key={i} className={alinear} style={{ left: `${posiciones[i] * 100}%` }}>{textos[i]}</span>
        );
      })}
    </div>
  );
}

export interface PuntoLinea {
  fecha: number;
  valor: number;
  /** Texto del eje X ("3 dic") */
  texto: string;
  /** Nombre accesible del punto */
  aria: string;
}

/** Línea de una sola serie con marcas seleccionables. */
export function GraficaLinea({ puntos, sel, onSel, formatoGuia, etiqueta }: {
  puntos: PuntoLinea[]; sel: number; onSel: (i: number) => void; formatoGuia: (v: number) => string; etiqueta: string;
}) {
  const [refEje, ancho] = useAncho<HTMLDivElement>();
  const esc = escala(puntos.map((p) => p.valor));
  const xs = posicionesX(puntos.map((p) => p.fecha));
  const ys = puntos.map((p) => (1 - esc.pos(p.valor)) * 100);
  const linea = xs.map((x, i) => `${i ? 'L' : 'M'}${x * 100},${ys[i]}`).join(' ');
  const area = puntos.length > 1 ? `${linea} L${xs[xs.length - 1] * 100},100 L${xs[0] * 100},100 Z` : '';
  return (
    <div>
      <div className="grafica pg-linea">
        <Guias valores={esc.guias} pos={esc.pos} formato={formatoGuia} />
        <div className="area">
          <div className="pg-cruz" style={{ left: `${xs[sel] * 100}%` }} aria-hidden="true" />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {area && <path d={area} fill="var(--acento-tinte)" stroke="none" />}
            {puntos.length > 1 && (
              <path d={linea} fill="none" stroke="var(--acento)" strokeWidth={2} strokeLinejoin="round"
                strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            )}
          </svg>
          <div role="group" aria-label={etiqueta} onKeyDown={teclasSeleccion(puntos.length, sel, onSel)}>
            {puntos.map((p, i) => {
              // Cada punto se queda con la franja vertical más cercana a él: tocar en cualquier
              // altura de esa franja lo selecciona (como una cruz que busca la fecha).
              const [desde, hasta] = franja(xs, i);
              return (
                <button key={p.fecha + '-' + i} type="button" className="pg-zona" data-i={i}
                  style={{ left: `${desde * 100}%`, width: `${(hasta - desde) * 100}%` }} aria-pressed={i === sel}
                  tabIndex={i === sel ? 0 : -1} aria-label={p.aria} onClick={() => onSel(i)}>
                  <span className="pg-punto" style={{
                    left: `${((xs[i] - desde) / (hasta - desde)) * 100}%`,
                    top: `calc(12px + ${ys[i] / 100} * (100% - 24px))`,
                  }} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <EjeX posiciones={xs} textos={puntos.map((p) => p.texto)} anchoRef={refEje} ancho={ancho} />
    </div>
  );
}

export interface Columna {
  valor: number;
  texto: string;
  aria: string;
}

/** Columnas finas que nacen en 0, seleccionables. */
export function GraficaColumnas({ columnas, sel, onSel, formatoGuia, etiqueta }: {
  columnas: Columna[]; sel: number; onSel: (i: number) => void; formatoGuia: (v: number) => string; etiqueta: string;
}) {
  const [refEje, ancho] = useAncho<HTMLDivElement>();
  const esc = escala(columnas.map((c) => c.valor), { desdeCero: true, guias: 3 });
  const n = columnas.length;
  const centros = columnas.map((_, i) => (i + 0.5) / n);
  return (
    <div>
      <div className="grafica pg-columnas">
        <Guias valores={esc.guias} pos={esc.pos} formato={formatoGuia} />
        <div className="area" role="group" aria-label={etiqueta} onKeyDown={teclasSeleccion(n, sel, onSel)}>
          {columnas.map((c, i) => (
            <button key={i} type="button" data-i={i} aria-pressed={i === sel} tabIndex={i === sel ? 0 : -1}
              aria-label={c.aria} onClick={() => onSel(i)}>
              <span className={c.valor > 0 ? '' : 'cero'} style={{ height: c.valor > 0 ? `${esc.pos(c.valor) * 100}%` : undefined }} />
            </button>
          ))}
        </div>
      </div>
      <EjeX posiciones={centros} textos={columnas.map((c) => c.texto)} anchoRef={refEje} ancho={ancho} centrar />
    </div>
  );
}

/** Barras horizontales con etiqueta y número (sin selección: todo el dato ya está escrito). */
export function BarrasHorizontales({ filas, etiqueta }: { filas: { nombre: string; valor: number }[]; etiqueta: string }) {
  const max = Math.max(1, ...filas.map((f) => f.valor));
  return (
    <ul className="pg-horizontales" aria-label={etiqueta}>
      {filas.map((f) => (
        <li key={f.nombre} className="horizontal">
          <span>{f.nombre}</span>
          <span className="pista" aria-hidden="true"><span style={{ width: `${(f.valor / max) * 100}%` }} /></span>
          <b className="num">{f.valor}</b>
        </li>
      ))}
    </ul>
  );
}

/** Tarjeta de gráfica con su botón "Ver como tabla". */
export function TarjetaGrafica({ titulo, subtitulo, cabecera, tabla, pie, children }: {
  titulo: ReactNode; subtitulo?: ReactNode; cabecera?: ReactNode; tabla: ReactNode; pie?: ReactNode; children: ReactNode;
}) {
  const [verTabla, setVerTabla] = useState(false);
  const id = useId();
  return (
    <section className="tarjeta pg-tarjeta" aria-labelledby={`${id}-t`}>
      <div className="fila pg-titulo">
        <div style={{ minWidth: 0 }}>
          <h2 className="h2" id={`${id}-t`}>{titulo}</h2>
          {subtitulo && <p className="suave pequeno pg-sub">{subtitulo}</p>}
        </div>
        <button type="button" className="enlace" aria-controls={`${id}-c`} aria-expanded={verTabla}
          onClick={() => setVerTabla((v) => !v)}>
          {verTabla ? 'Ver gráfica' : 'Ver como tabla'}
        </button>
      </div>
      {cabecera}
      <div id={`${id}-c`}>{verTabla ? tabla : children}</div>
      {pie}
    </section>
  );
}

/** Tabla de datos accesible. Las columnas numéricas se alinean a la derecha. */
export function TablaDatos({ titulo, columnas, filas, numericas = [] }: {
  titulo: string; columnas: string[]; filas: (string | number)[][]; numericas?: number[];
}) {
  return (
    <div className="pg-tabla-envoltorio">
      <table className="pg-tabla">
        <caption className="solo-lector">{titulo}</caption>
        <thead>
          <tr>
            {columnas.map((c, i) => <th key={c} scope="col" className={numericas.includes(i) ? 'n' : ''}>{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {filas.map((f, r) => (
            <tr key={r}>
              {f.map((v, i) =>
                i === 0 ? <th key={i} scope="row">{v}</th> : <td key={i} className={numericas.includes(i) ? 'n num' : ''}>{v}</td>,
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
