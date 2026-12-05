import { useState } from 'react';
import { Icono } from '../../components/comunes.tsx';
import { EJERCICIOS_POR_ID } from '../../data/ejercicios.ts';
import { duracionTexto, escribirNumero, estadisticas, type Sesion } from '../../lib/entreno.ts';
import { entero, type Actualizar } from '../../lib/estado.ts';
import { useConfirmar } from './Confirmar.tsx';
import './entreno.css';

const POR_PAGINA = 10;

export const fechaSesion = (t: number) =>
  new Date(t).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

/** Sesiones guardadas, de la más reciente a la más antigua; cada una se puede abrir y borrar. */
export function Historial({ historial, actualizar }: { historial: Sesion[]; actualizar: Actualizar }) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const [cuantas, setCuantas] = useState(POR_PAGINA);
  const [dialogo, preguntar] = useConfirmar();
  const recientes = [...historial].sort((a, b) => b.inicio - a.inicio);

  if (recientes.length === 0)
    return <p className="vacio tarjeta">Aún no has guardado ningún entreno. Cuando termines el primero, aparecerá aquí.</p>;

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
      <ul className="lista-limpia historial">
        {recientes.slice(0, cuantas).map((s) => {
          const st = estadisticas(s);
          const abierto = abierta === s.id;
          const idDetalle = `detalle-${s.id}`;
          return (
            <li key={s.id} className="tarjeta sesion-historial">
              <button type="button" className="sesion-boton" aria-expanded={abierto} aria-controls={idDetalle}
                onClick={() => setAbierta(abierto ? null : s.id)}>
                <span className="sesion-texto">
                  <b>{s.nombre}</b>
                  <small className="suave primera-mayuscula">{fechaSesion(s.inicio)}</small>
                  <span className="datos-sesion pequeno num">
                    <span><Icono nombre="reloj" tam={14} /> {s.fin ? duracionTexto(s.fin - s.inicio) : '—'}</span>
                    <span>{entero(st.volumen)} kg</span>
                    <span>{st.hechas} {st.hechas === 1 ? 'serie' : 'series'}</span>
                    {st.records > 0 && <span className="record">{st.records} PR</span>}
                  </span>
                </span>
                <span className={`chevron${abierto ? ' abierto' : ''}`} aria-hidden="true"><Icono nombre="atras" tam={20} /></span>
              </button>
              {abierto && (
                <div id={idDetalle} className="detalle-sesion">
                  {s.ejercicios.map((ej, i) => (
                    <div key={`${ej.id}-${i}`} className="detalle-ejercicio">
                      <b className="pequeno">{EJERCICIOS_POR_ID[ej.id]?.nombre ?? ej.id}</b>
                      <ol className="lista-limpia detalle-series num">
                        {ej.series.filter((x) => x.hecha).map((x, j) => (
                          <li key={j}>
                            <span className="suave">{j + 1}</span> {escribirNumero(x.kg ?? 0)} kg × {x.reps ?? 0}
                            {x.record && <span className="record"> PR</span>}
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                  <button type="button" className="boton peligro" onClick={() => borrar(s)}>
                    <Icono nombre="papelera" tam={18} /> Borrar entreno
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {recientes.length > cuantas && (
        <button type="button" className="boton secundario bloque" onClick={() => setCuantas((n) => n + POR_PAGINA)}>
          Ver más ({recientes.length - cuantas})
        </button>
      )}
      {dialogo}
    </>
  );
}
