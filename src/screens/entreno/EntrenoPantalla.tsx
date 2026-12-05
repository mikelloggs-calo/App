import { useState } from 'react';
import { Cabecera, Icono } from '../../components/comunes.tsx';
import { EJERCICIOS_POR_ID, type Rutina } from '../../data/ejercicios.ts';
import { duracionTexto, escribirNumero, estadisticas, nuevaSesion, unoRM, type Sesion } from '../../lib/entreno.ts';
import { DIAS, entero, hoyIndice } from '../../lib/estado.ts';
import type { PropsPantalla } from '../tipos.ts';
import { Historial } from './Historial.tsx';
import { SesionActiva } from './SesionActiva.tsx';
import './entreno.css';

export default function EntrenoPantalla(props: PropsPantalla) {
  const [resumen, setResumen] = useState<Sesion | null>(null);
  if (props.estado.sesion) return <SesionActiva {...props} onTerminada={setResumen} />;
  if (resumen) return <Resumen sesion={resumen} onHecho={() => setResumen(null)} />;
  return <Inicio {...props} />;
}

const listaEjercicios = (r: Rutina) =>
  r.ejercicios.map((x) => EJERCICIOS_POR_ID[x.id]?.nombre ?? x.id).join(' · ');

function Inicio({ estado, actualizar, ir }: PropsPantalla) {
  const dia = hoyIndice();
  const deHoy = estado.rutinas.find((r) => r.id === estado.semana[dia]) ?? null;
  const empezar = (rutina: Rutina | null) =>
    actualizar((e) => (e.sesion ? {} : { sesion: nuevaSesion(rutina, e.historial), descansoFin: null }));

  return (
    <>
      <Cabecera ante={DIAS[dia]} titulo="Entreno" />

      {deHoy ? (
        <section className="tarjeta acento" aria-labelledby="rutina-hoy">
          <p className="pequeno suave sin-margen">Rutina de hoy</p>
          <h2 id="rutina-hoy" className="grande sin-margen">{deHoy.nombre}</h2>
          <p className="pequeno suave sin-margen">
            {deHoy.ejercicios.length
              ? `${deHoy.ejercicios.length} ejercicios · ${deHoy.ejercicios.reduce((a, x) => a + x.series, 0)} series`
              : 'Esta rutina aún no tiene ejercicios'}
          </p>
          {deHoy.ejercicios.length > 0 && <p className="pequeno sin-margen lista-ejercicios">{listaEjercicios(deHoy)}</p>}
          <button type="button" className="boton blanco bloque" onClick={() => empezar(deHoy)}>
            <Icono nombre="play" tam={18} /> Empezar
          </button>
        </section>
      ) : (
        <section className="tarjeta" aria-labelledby="rutina-hoy">
          <p className="pequeno suave sin-margen">Rutina de hoy</p>
          <h2 id="rutina-hoy" className="grande sin-margen">Hoy descansas</h2>
          <p className="suave pequeno sin-margen">
            Descansar también es entrenar. Si te apetece moverte, empieza un entreno libre o elige una rutina.
          </p>
        </section>
      )}

      <button type="button" className="boton secundario bloque boton-libre" onClick={() => empezar(null)}>
        <Icono nombre="mas" tam={20} /> Entreno libre
      </button>

      <div className="rejilla-2">
        <button type="button" className="tarjeta acceso" onClick={() => ir('progreso')}>
          <Icono nombre="progreso" />
          <b>Progreso</b>
          <small className="suave">Récords y volumen</small>
        </button>
        <button type="button" className="tarjeta acceso" onClick={() => ir('rutinas')}>
          <Icono nombre="editar" />
          <b>Editar rutinas y semana</b>
        </button>
      </div>

      <h2 className="etiqueta">Rutinas</h2>
      {estado.rutinas.length === 0 && (
        <p className="vacio tarjeta">No tienes rutinas. Crea una en «Editar rutinas y semana».</p>
      )}
      <ul className="lista-limpia rutinas-lista">
        {estado.rutinas.map((r) => {
          const dias = estado.semana.flatMap((id, i) => (id === r.id ? [DIAS[i]] : []));
          return (
            <li key={r.id} className="tarjeta rutina-tarjeta">
              <div className="fila">
                <div style={{ minWidth: 0 }}>
                  <h3 className="h3">{r.nombre}</h3>
                  <p className="pequeno suave sin-margen">{dias.length ? dias.join(', ') : 'Sin día asignado'}</p>
                </div>
                <button type="button" className="boton pildora" aria-label={`Empezar ${r.nombre}`}
                  disabled={r.ejercicios.length === 0} onClick={() => empezar(r)}>
                  Empezar
                </button>
              </div>
              <p className="pequeno sin-margen lista-ejercicios">
                {r.ejercicios.length ? listaEjercicios(r) : <span className="suave">Sin ejercicios</span>}
              </p>
            </li>
          );
        })}
      </ul>

      <h2 className="etiqueta">Historial</h2>
      <Historial historial={estado.historial} actualizar={actualizar} />
    </>
  );
}

function Resumen({ sesion, onHecho }: { sesion: Sesion; onHecho: () => void }) {
  const st = estadisticas(sesion);
  const conRecord = sesion.ejercicios.filter((ej) => ej.series.some((x) => x.record));
  return (
    <>
      <Cabecera ante="Entreno guardado" titulo="¡Buen trabajo!" />
      <section className="tarjeta acento" aria-labelledby="resumen-nombre">
        <h2 id="resumen-nombre" className="h2">{sesion.nombre}</h2>
        <div className="rejilla-2 resumen-datos">
          <div><small className="suave">Duración</small><b className="num">{duracionTexto((sesion.fin ?? Date.now()) - sesion.inicio)}</b></div>
          <div><small className="suave">Volumen</small><b className="num">{entero(st.volumen)} kg</b></div>
          <div><small className="suave">Series</small><b className="num">{st.hechas}</b></div>
          <div><small className="suave">Récords</small><b className="num">{st.records}</b></div>
        </div>
      </section>
      {conRecord.length > 0 && (
        <section className="tarjeta" aria-labelledby="resumen-records">
          <h2 id="resumen-records" className="h3">Nuevos récords</h2>
          <ul className="lista lista-limpia">
            {conRecord.map((ej) => {
              const mejor = ej.series
                .filter((x) => x.record)
                .reduce((a, x) => (unoRM(x.kg ?? 0, x.reps ?? 0) > unoRM(a.kg ?? 0, a.reps ?? 0) ? x : a));
              return (
                <li key={ej.id} className="fila fila-record">
                  <span>{EJERCICIOS_POR_ID[ej.id]?.nombre ?? ej.id}</span>
                  <span className="record-detalle num">
                    {escribirNumero(mejor.kg ?? 0)} kg × {mejor.reps ?? 0}
                    <span className="record">PR</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <button type="button" className="boton bloque" onClick={onHecho}>Hecho</button>
    </>
  );
}
