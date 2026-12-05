import { useDeferredValue, useMemo, useState, type CSSProperties } from 'react';
import { Icono } from '../../components/comunes.tsx';
import { EJERCICIOS_POR_ID } from '../../data/ejercicios.ts';
import { duracionTexto, escribirNumero, estadisticas, type Sesion } from '../../lib/entreno.ts';
import { entero, type Actualizar } from '../../lib/estado.ts';
import { useConfirmar } from './Confirmar.tsx';
import './entreno.css';

const POR_PAGINA = 10;
/** Tope del escalonado: a partir de aquí todas entran a la vez (no hacemos esperar). */
const MAX_ESCALON = 6;
const SIN_HISTORIAL: Sesion[] = [];

export const fechaSesion = (t: number) =>
  new Date(t).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * Sesiones guardadas, de la más reciente a la más antigua; cada una se puede abrir y borrar.
 * La lista se calcula en segundo plano (useDeferredValue): mientras, se ve un esqueleto que
 * solo aparece si tarda (con retraso), y luego las tarjetas entran escalonadas.
 */
export function Historial({ historial, actualizar }: { historial: Sesion[]; actualizar: Actualizar }) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const [cuantas, setCuantas] = useState(POR_PAGINA);
  const [dialogo, preguntar] = useConfirmar();
  const diferido = useDeferredValue(historial, SIN_HISTORIAL);
  // Solo la primera vez (después, mientras se recalcula, seguimos viendo la lista anterior).
  const cargando = diferido === SIN_HISTORIAL && historial.length > 0;
  const recientes = useMemo(
    () => [...diferido].sort((a, b) => b.inicio - a.inicio).map((s) => ({ s, st: estadisticas(s) })),
    [diferido],
  );

  if (cargando) return <EsqueletoHistorial filas={Math.min(3, historial.length)} />;

  if (recientes.length === 0)
    return (
      <div className="vacio-sesion tarjeta">
        <span className="vacio-icono" aria-hidden="true"><Icono nombre="reloj" tam={26} /></span>
        <p>Aún no has guardado ningún entreno. Cuando termines el primero, aparecerá aquí.</p>
      </div>
    );

  const borrar = (s: Sesion) =>
    preguntar({
      titulo: '¿Borrar este entreno?',
      texto: `${s.nombre}, ${fechaSesion(s.inicio)}. Se quitará del historial y de tu progreso.`,
      si: 'Borrar', peligro: true,
      accion: () => {
        actualizar((e) => ({ historial: e.historial.filter((x) => x.id !== s.id) }));
        setAbierta(null);
      },
    });

  return (
    <>
      <ul className="lista-limpia historial-lista aparecer-escalonado">
        {recientes.slice(0, cuantas).map(({ s, st }, i) => {
          const abierto = abierta === s.id;
          const idDetalle = `detalle-${s.id}`;
          return (
            <li key={s.id} className="tarjeta sesion-historial" style={{ '--i': Math.min(i % POR_PAGINA, MAX_ESCALON) } as CSSProperties}>
              <button type="button" className="sesion-boton" aria-expanded={abierto} aria-controls={idDetalle}
                onClick={() => setAbierta(abierto ? null : s.id)}>
                <span className="sesion-texto">
                  <span className="sesion-titulo">
                    <b>{s.nombre}</b>
                    {st.records > 0 && <span className="insignia-pr">{st.records} PR</span>}
                  </span>
                  <small className="primera-mayuscula">{fechaSesion(s.inicio)}</small>
                  <span className="datos-sesion num">
                    <span><Icono nombre="reloj" tam={14} /> {s.fin ? duracionTexto(s.fin - s.inicio) : '—'}</span>
                    <span>{entero(st.volumen)} kg</span>
                    <span>{st.hechas} {st.hechas === 1 ? 'serie' : 'series'}</span>
                  </span>
                </span>
                <span className={`chevron-giro${abierto ? ' abierto' : ''}`} aria-hidden="true"><Icono nombre="abajo" tam={20} /></span>
              </button>
              {abierto && (
                <div id={idDetalle} className="detalle-sesion aparecer">
                  {s.ejercicios.map((ej, k) => (
                    <div key={`${ej.id}-${k}`} className="detalle-ejercicio">
                      <b>{EJERCICIOS_POR_ID[ej.id]?.nombre ?? ej.id}</b>
                      <ol className="lista-limpia detalle-series num">
                        {ej.series.filter((x) => x.hecha).map((x, j) => (
                          <li key={j} className={x.record ? 'con-record' : undefined}>
                            <span className="detalle-n">{j + 1}</span> {escribirNumero(x.kg ?? 0)} kg × {x.reps ?? 0}
                            {x.record && <span className="insignia-pr mini">PR</span>}
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                  <button type="button" className="boton peligro borrar-sesion" onClick={() => borrar(s)}>
                    <Icono nombre="papelera" tam={18} /> Borrar entreno
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {recientes.length > cuantas && (
        <button type="button" className="boton secundario bloque pulsable" onClick={() => setCuantas((n) => n + POR_PAGINA)}>
          Ver más ({recientes.length - cuantas})
        </button>
      )}
      {dialogo}
    </>
  );
}

/** Tarjetas de carga con la forma de las del historial. */
export function EsqueletoHistorial({ filas = 3 }: { filas?: number }) {
  return (
    <ul className="lista-limpia historial-lista historial-esqueleto" aria-busy="true" aria-label="Cargando historial">
      {Array.from({ length: filas }, (_, i) => (
        <li key={i} className="tarjeta esqueleto-sesion">
          <span className="esqueleto" style={{ width: '48%', height: 16 }} />
          <span className="esqueleto" style={{ width: '36%', height: 12 }} />
          <span className="esqueleto" style={{ width: '70%', height: 12 }} />
        </li>
      ))}
    </ul>
  );
}
