// Gráficas propias (SVG + HTML, sin librerías) del Panel: líneas, columnas, calendario de calor,
// barras horizontales y pares de barras. Colores en variables CSS de progreso.css (claro y oscuro).
import {
  useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject,
} from 'react';
import { escala, etiquetasVisibles, posicionesX, type DiaCalor } from './datos.ts';
import './progreso.css';

/** Ancho en px de un elemento (las gráficas se dibujan a tamaño real: líneas de 2 px y puntos redondos). */
function useAncho<T extends HTMLElement>(inicial = 300): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [ancho, setAncho] = useState(inicial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setAncho(Math.max(120, Math.round(el.clientWidth || inicial)));
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [inicial]);
  return [ref, ancho];
}

/** Flechas, Inicio, Fin y Re/Av Pág mueven la selección (patrón de control deslizante). */
function teclas(n: number, sel: number, onSel: (i: number) => void) {
  return (e: KeyboardEvent<HTMLElement>) => {
    const salto = Math.max(1, Math.round(n / 10));
    const mapa: Record<string, number> = {
      ArrowRight: sel + 1, ArrowUp: sel + 1, ArrowLeft: sel - 1, ArrowDown: sel - 1,
      Home: 0, End: n - 1, PageUp: sel + salto, PageDown: sel - salto,
    };
    if (!(e.key in mapa)) return;
    e.preventDefault();
    onSel(Math.max(0, Math.min(n - 1, mapa[e.key])));
  };
}

/** Capa táctil sobre el área de trazado: tocar o arrastrar en horizontal busca el punto más cercano. */
function CapaSeleccion({ xs, sel, onSel, etiqueta, valorTexto, style }: {
  xs: number[]; sel: number; onSel: (i: number) => void; etiqueta: string; valorTexto: string; style: CSSProperties;
}) {
  const elegir = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    let mejor = 0;
    for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - x) < Math.abs(xs[mejor] - x)) mejor = i;
    if (mejor !== sel) onSel(mejor);
  };
  return (
    <div className="pg-capa" role="slider" tabIndex={0} aria-label={etiqueta} aria-valuemin={1} aria-valuemax={xs.length}
      aria-valuenow={sel + 1} aria-valuetext={valorTexto} style={style}
      onPointerDown={elegir}
      onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) elegir(e); }}
      onKeyDown={teclas(xs.length, sel, onSel)} />
  );
}

function EjeX({ xs, textos, ancho, izq }: { xs: number[]; textos: string[]; ancho: number; izq: number }) {
  const visibles = etiquetasVisibles(xs.map((x) => x / ancho), ancho, 54);
  return (
    <g className="pg-eje-x" aria-hidden="true">
      {visibles.map((i) => {
        const x = izq + xs[i];
        const ancla = xs.length > 1 && xs[i] < 22 ? 'start' : xs.length > 1 && xs[i] > ancho - 22 ? 'end' : 'middle';
        return <text key={i} x={x} y={0} textAnchor={ancla}>{textos[i]}</text>;
      })}
    </g>
  );
}

function Guias({ guias, y, izq, der, formato }: {
  guias: number[]; y: (v: number) => number; izq: number; der: number; formato: (v: number) => string;
}) {
  return (
    <g aria-hidden="true">
      {guias.map((v) => (
        <g key={v}>
          <line className="pg-guia" x1={izq} x2={der} y1={y(v)} y2={y(v)} />
          <text className="pg-guia-texto" x={izq - 6} y={y(v)} dy="0.32em" textAnchor="end">{formato(v)}</text>
        </g>
      ))}
    </g>
  );
}

export interface SerieLinea {
  nombre: string;
  /** Clase de color: 's1' (azul) o 's2' (naranja). */
  clase: 's1' | 's2';
  valores: number[];
  /** Texto corto del último valor (etiqueta directa al final de la línea). */
  final: string;
}

const ALTO_LINEA = 176;
const M = { arriba: 12, abajo: 26, izq: 40 };

/** Una o dos líneas sobre el mismo eje, con récords marcados y cruz de selección. */
export function GraficaLineas({ series, fechas, records, sel, onSel, formatoEje, textoX, etiqueta, valorTexto }: {
  series: SerieLinea[]; fechas: number[]; records: boolean[]; sel: number; onSel: (i: number) => void;
  formatoEje: (v: number) => string; textoX: (i: number) => string; etiqueta: string; valorTexto: string;
}) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const der = 50; // sitio para la etiqueta directa del final
  const w = ancho - M.izq - der;
  const h = ALTO_LINEA - M.arriba - M.abajo;
  const esc = escala(series.flatMap((s) => s.valores.filter((v) => v > 0)));
  const y = (v: number) => M.arriba + (1 - esc.pos(v)) * h;
  const xs = posicionesX(fechas).map((p) => p * w);
  const n = fechas.length;
  const ultimo = n - 1;
  // Etiquetas finales: si se pisan, solo la de la primera serie (la otra queda en la leyenda y la lectura).
  const yFinales = series.map((s) => y(s.valores[ultimo]));
  const pisan = series.length > 1 && Math.abs(yFinales[0] - yFinales[1]) < 15;

  return (
    <div className="pg-grafica" ref={ref}>
      <svg width={ancho} height={ALTO_LINEA} aria-hidden="true" className="pg-svg">
        <Guias guias={esc.guias} y={y} izq={M.izq} der={M.izq + w} formato={formatoEje} />
        <g transform={`translate(${M.izq} 0)`}>
          <line className="pg-cruz" x1={xs[sel]} x2={xs[sel]} y1={M.arriba - 6} y2={M.arriba + h} />
          {series.map((s) => (
            n > 1 && (
              <path key={s.nombre} className={`pg-trazo ${s.clase}`} pathLength={1}
                d={s.valores.map((v, i) => `${i ? 'L' : 'M'}${xs[i].toFixed(1)},${y(v).toFixed(1)}`).join('')} />
            )
          ))}
          {/* Récords de la serie principal */}
          {records.map((r, i) => r && i !== sel && (
            <circle key={`r${i}`} className={`pg-punto ${series[0].clase} pg-aparece`} cx={xs[i]} cy={y(series[0].valores[i])} r={4.5} />
          ))}
          {series.map((s) => (
            <circle key={`sel-${s.nombre}`} className={`pg-punto pg-punto-sel ${s.clase}`} cx={xs[sel]} cy={y(s.valores[sel])} r={5.5} />
          ))}
          {series.map((s, k) => (pisan && k > 0) ? null : (
            <text key={`fin-${s.nombre}`} className="pg-final pg-aparece" x={xs[ultimo] + 9} y={yFinales[k]} dy="0.32em">{s.final}</text>
          ))}
        </g>
        <g transform={`translate(0 ${ALTO_LINEA - 6})`}>
          <EjeX xs={xs} textos={fechas.map((_, i) => textoX(i))} ancho={w} izq={M.izq} />
        </g>
      </svg>
      <CapaSeleccion xs={xs} sel={sel} onSel={onSel} etiqueta={etiqueta} valorTexto={valorTexto}
        style={{ left: M.izq - 8, width: w + 16, top: 0, height: M.arriba + h + 8 }} />
    </div>
  );
}

const ALTO_COLUMNAS = 168;

/** Columnas que nacen en 0, con la media como línea de referencia y selección por toque. */
export function GraficaColumnas({ valores, textos, media, sel, onSel, formatoEje, etiqueta, valorTexto }: {
  valores: number[]; textos: string[]; media?: number; sel: number; onSel: (i: number) => void;
  formatoEje: (v: number) => string; etiqueta: string; valorTexto: string;
}) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const der = 8;
  const w = ancho - M.izq - der;
  const h = ALTO_COLUMNAS - M.arriba - M.abajo;
  const esc = escala([...valores, media ?? 0], { desdeCero: true, guias: 3 });
  const y = (v: number) => M.arriba + (1 - esc.pos(v)) * h;
  const n = valores.length;
  const hueco = w / n;
  const grosor = Math.max(2, Math.min(24, hueco - 2, hueco * 0.72));
  const xs = valores.map((_, i) => (i + 0.5) * hueco);
  const base = M.arriba + h;

  return (
    <div className="pg-grafica" ref={ref}>
      <svg width={ancho} height={ALTO_COLUMNAS} aria-hidden="true" className="pg-svg">
        <Guias guias={esc.guias} y={y} izq={M.izq} der={M.izq + w} formato={formatoEje} />
        <g transform={`translate(${M.izq} 0)`}>
          <rect className="pg-realce" x={xs[sel] - hueco / 2} width={hueco} y={M.arriba - 4} height={h + 4} rx={6} />
          {valores.map((v, i) => {
            if (v <= 0) return <rect key={i} className="pg-cero" x={xs[i] - grosor / 2} y={base - 1} width={grosor} height={1} />;
            const alto = Math.max(1, base - y(v));
            const r = Math.min(4, grosor / 2, alto);
            const x0 = xs[i] - grosor / 2;
            const x1 = xs[i] + grosor / 2;
            const top = base - alto;
            // Extremo de datos redondeado (4 px), base recta.
            const d = `M${x0},${base}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x1 - r}Q${x1},${top} ${x1},${top + r}V${base}Z`;
            return (
              <path key={i} d={d} className={`pg-columna s1${i === sel ? ' sel' : ''}`}
                style={{ '--i': Math.min(i, 20) } as CSSProperties} />
            );
          })}
          {media != null && media > 0 && (
            <line className="pg-media pg-aparece" x1={0} x2={w} y1={y(media)} y2={y(media)} />
          )}
        </g>
        <g transform={`translate(0 ${ALTO_COLUMNAS - 6})`}>
          <EjeX xs={xs} textos={textos} ancho={w} izq={M.izq} />
        </g>
      </svg>
      <CapaSeleccion xs={xs} sel={sel} onSel={onSel} etiqueta={etiqueta} valorTexto={valorTexto}
        style={{ left: M.izq, width: w, top: 0, height: base + 4 }} />
    </div>
  );
}

const LETRAS_DIA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/** Calendario de calor: columnas = semanas, filas = días. Flechas para moverse por días y semanas. */
export function CalendarioCalor({ columnas, sel, onSel, textoDia, textoMes }: {
  columnas: DiaCalor[][]; sel: number; onSel: (i: number) => void;
  textoDia: (d: DiaCalor) => string; textoMes: (fecha: number) => string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const dias = columnas.flat();
  const mover = (e: KeyboardEvent<HTMLDivElement>) => {
    const pasos: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 7, ArrowLeft: -7 };
    let sig = sel;
    if (e.key in pasos) sig = sel + pasos[e.key];
    else if (e.key === 'Home') sig = 0;
    else if (e.key === 'End') sig = dias.findLastIndex((d) => !d.futuro);
    else return;
    e.preventDefault();
    if (sig < 0 || sig >= dias.length || dias[sig].futuro) return;
    onSel(sig);
    ref.current?.querySelector<HTMLElement>(`[data-i="${sig}"]`)?.focus();
  };
  // Mes encima de la semana en que empieza (la primera columna solo si el siguiente no está pegado).
  const mes = (i: number) => new Date(columnas[i][0].fecha).getMonth();
  const inicios = columnas.map((_, i) => i > 0 && mes(i) !== mes(i - 1));
  const meses = columnas.map((c, i) =>
    inicios[i] || (i === 0 && !inicios.slice(1, 3).some(Boolean)) ? textoMes(c[0].fecha) : '');
  const estilo = { '--semanas': columnas.length } as CSSProperties;
  return (
    <div className="pg-calor" style={estilo}>
      <div className="pg-calor-meses" aria-hidden="true">
        <span />
        {meses.map((m, i) => <span key={i}>{m}</span>)}
      </div>
      <div className="pg-calor-cuerpo">
        <div className="pg-calor-dias" aria-hidden="true">
          {LETRAS_DIA.map((l, i) => <span key={l}>{i % 2 === 0 ? l : ''}</span>)}
        </div>
        <div className="pg-calor-rejilla" role="group" aria-label="Días entrenados. Usa las flechas para moverte por días y semanas."
          ref={ref} onKeyDown={mover}>
          {dias.map((d, i) => d.futuro ? <span key={i} className="pg-celda futuro" aria-hidden="true" /> : (
            <button key={i} type="button" data-i={i} className={`pg-celda n${d.nivel}`} aria-pressed={i === sel}
              tabIndex={i === sel ? 0 : -1} aria-label={textoDia(d)} onClick={() => onSel(i)}
              style={{ '--i': Math.floor(i / 7) } as CSSProperties} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Escala de la leyenda del calendario: Menos ▢▢▢▢▢ Más. */
export function LeyendaCalor() {
  return (
    <div className="pg-leyenda-calor" aria-hidden="true">
      <span>Menos</span>
      {[0, 1, 2, 3, 4].map((n) => <span key={n} className={`pg-celda n${n}`} />)}
      <span>Más</span>
    </div>
  );
}

export interface FilaBarra {
  id: string;
  nombre: ReactNode;
  valor: number;
  /** Cifra al final de la barra. */
  texto: string;
  /** Línea de detalle debajo (p. ej. "24 de 26 productos"). */
  nota?: ReactNode;
  /** En modo énfasis, la fila destacada va en color y el resto en gris. */
  destacada?: boolean;
}

/** Barras horizontales desde 0, con el nombre y la cifra escritos (todo dato es legible sin tocar). */
export function BarrasHorizontales({ filas, enfasis = false, compacta = false, etiqueta }: {
  filas: FilaBarra[]; enfasis?: boolean; compacta?: boolean; etiqueta: string;
}) {
  const max = Math.max(1e-9, ...filas.map((f) => f.valor));
  return (
    <ul className={`pg-barras${compacta ? ' compacta' : ''}`} aria-label={etiqueta}>
      {filas.map((f, i) => (
        <li key={f.id}>
          <span className="pg-barras-nombre">{f.nombre}</span>
          <span className="pg-pista" aria-hidden="true">
            <span className={`pg-barra ${enfasis && !f.destacada ? 'gris' : 's1'}`}
              style={{ width: `${(f.valor / max) * 100}%`, '--i': i } as CSSProperties} />
          </span>
          <b className="pg-barras-valor num">{f.texto}</b>
          {f.nota && <span className="pg-barras-nota suave pequeno">{f.nota}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Pares de barras (anterior en gris, actual en color), cada métrica con su propia escala. */
export function ParesBarras({ filas, nombreAnterior, nombreActual }: {
  filas: { id: string; nombre: string; anterior: number; actual: number; textoAnterior: string; textoActual: string }[];
  nombreAnterior: string; nombreActual: string;
}) {
  return (
    <ul className="pg-pares" aria-hidden="true">
      {filas.map((f, i) => {
        const max = Math.max(1e-9, f.anterior, f.actual);
        return (
          <li key={f.id}>
            <span className="pg-pares-nombre">{f.nombre}</span>
            {([['gris', f.anterior, f.textoAnterior, nombreAnterior], ['s1', f.actual, f.textoActual, nombreActual]] as const).map(
              ([clase, v, t, quien], k) => (
                <span key={k} className="pg-pares-fila" title={quien}>
                  <span className="pg-pista">
                    <span className={`pg-barra ${clase}`} style={{ width: `${(v / max) * 100}%`, '--i': i * 2 + k } as CSSProperties} />
                  </span>
                  <b className="num">{t}</b>
                </span>
              ),
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Leyenda: la marca imita a la de la gráfica (línea, barra o punto). */
export function Leyenda({ items }: { items: { nombre: string; clase: string; forma: 'linea' | 'barra' | 'punto' }[] }) {
  return (
    <ul className="pg-leyenda" aria-hidden="true">
      {items.map((it) => (
        <li key={it.nombre}><span className={`pg-clave ${it.forma} ${it.clase}`} />{it.nombre}</li>
      ))}
    </ul>
  );
}

/**
 * Tarjeta de gráfica: título, resumen en texto (también es la descripción accesible) y
 * botón "Ver como tabla" que cambia la gráfica por su tabla equivalente.
 */
export function TarjetaGrafica({ titulo, subtitulo, resumen, cabecera, tabla, pie, controles, children }: {
  titulo: ReactNode; subtitulo?: ReactNode; resumen: ReactNode; cabecera?: ReactNode; tabla: ReactNode;
  pie?: ReactNode; controles?: ReactNode; children: ReactNode;
}) {
  const [verTabla, setVerTabla] = useState(false);
  const id = useId();
  return (
    <section className="tarjeta pg-tarjeta" aria-labelledby={`${id}-t`} aria-describedby={`${id}-r`}>
      <div className="pg-titulo">
        <div style={{ minWidth: 0 }}>
          <h2 className="h2" id={`${id}-t`}>{titulo}</h2>
          {subtitulo && <p className="suave pequeno pg-sub">{subtitulo}</p>}
        </div>
        <button type="button" className="enlace pg-ver-tabla" aria-controls={`${id}-c`} aria-expanded={verTabla}
          aria-label={verTabla ? 'Ver como gráfica' : 'Ver como tabla'}
          onClick={() => setVerTabla((v) => !v)}>
          {verTabla ? 'Gráfica' : 'Tabla'}
        </button>
      </div>
      {controles}
      <p className="pg-resumen-texto" id={`${id}-r`}>{resumen}</p>
      <div id={`${id}-c`} className="pg-contenido">
        {verTabla ? tabla : <>{cabecera}{children}</>}
      </div>
      {pie}
    </section>
  );
}

/** Tabla de datos accesible. Las columnas numéricas se alinean a la derecha. */
export function TablaDatos({ titulo, columnas, filas, numericas = [] }: {
  titulo: string; columnas: string[]; filas: (string | number)[][]; numericas?: number[];
}) {
  return (
    <div className="pg-tabla-envoltorio" tabIndex={0} role="region" aria-label={titulo}>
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

/** Ejemplo estático (datos inventados) para el estado vacío. */
export function LineaEjemplo() {
  const v = [60, 62, 61, 65, 66, 68, 67, 71, 72, 75];
  const w = 300;
  const h = 96;
  const pts = v.map((x, i) => [(i / (v.length - 1)) * (w - 16) + 8, h - 10 - ((x - 58) / 19) * (h - 22)]);
  const d = pts.map(([x, yy], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${yy.toFixed(1)}`).join('');
  return (
    <svg className="pg-ejemplo" viewBox={`0 0 ${w} ${h}`} role="img"
      aria-label="Ejemplo con datos inventados: una línea que sube poco a poco, como la de tu 1RM estimado cuando progreses.">
      {[0.25, 0.5, 0.75].map((f) => <line key={f} className="pg-guia" x1={0} x2={w} y1={h * f} y2={h * f} />)}
      <path className="pg-trazo s1" pathLength={1} d={d} />
      <circle className="pg-punto s1" cx={pts[7][0]} cy={pts[7][1]} r={4.5} />
      <circle className="pg-punto s1" cx={pts[9][0]} cy={pts[9][1]} r={4.5} />
    </svg>
  );
}
