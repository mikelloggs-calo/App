import { useMemo, useState, type CSSProperties } from 'react';
import { Cabecera, Icono } from '../../components/comunes.tsx';
import { EJERCICIOS_POR_ID, type Rutina } from '../../data/ejercicios.ts';
import { duracionTexto, escribirNumero, estadisticas, nuevaSesion, unoRM, type Sesion } from '../../lib/entreno.ts';
import { DIAS, entero, hoyIndice, LETRAS } from '../../lib/estado.ts';
import { analizar, pesosParaEmpezar, visibles } from '../../lib/sugerencias.ts';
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

const nombreEjercicio = (id: string) => EJERCICIOS_POR_ID[id]?.nombre ?? id;
const totalSeries = (r: Rutina) => r.ejercicios.reduce((a, x) => a + x.series, 0);
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Ejercicios que se nombran en la tarjeta de hoy; el resto se resume. */
const MAX_CHIPS = 6;

/** «Lunes», «Lunes y jueves», «L, X, V» o «Todos los días»: siempre en una línea. */
function textoDias(dias: number[]): string {
  if (!dias.length) return 'Sin día asignado';
  if (dias.length === 7) return 'Todos los días';
  if (dias.length <= 2) return dias.map((d, i) => (i ? DIAS[d].toLowerCase() : DIAS[d])).join(' y ');
  return dias.map((d) => LETRAS[d]).join(', ');
}

function Inicio({ estado, actualizar, ir }: PropsPantalla) {
  const dia = hoyIndice();
  const { rutinas, semana, historial, sugerenciasOcultas } = estado;
  const analisis = useMemo(() => analizar({ rutinas, semana, historial }), [rutinas, semana, historial]);
  const sugerencias = visibles(analisis, sugerenciasOcultas);
  const deHoy = estado.rutinas.find((r) => r.id === estado.semana[dia]) ?? null;
  const empezar = (rutina: Rutina | null) =>
    actualizar((e) => (e.sesion ? {} : { sesion: nuevaSesion(rutina, e.historial, Date.now(), rutina ? pesosParaEmpezar(e) : {}), descansoFin: null }));

  return (
    <>
      <Cabecera ante={DIAS[dia]} titulo="Entreno" />

      {deHoy ? (
        <section className="tarjeta acento hoy-rutina" aria-labelledby="rutina-hoy">
          <p className="hoy-rutina-ante">Rutina de hoy</p>
          <h2 id="rutina-hoy" className="hoy-rutina-nombre">{deHoy.nombre}</h2>
          <p className="hoy-rutina-meta num">
            {deHoy.ejercicios.length
              ? `${plural(deHoy.ejercicios.length, 'ejercicio', 'ejercicios')}, ${plural(totalSeries(deHoy), 'serie', 'series')}`
              : 'Esta rutina aún no tiene ejercicios'}
          </p>
          {deHoy.ejercicios.length > 0 && (
            <ul className="lista-limpia hoy-rutina-ejercicios" aria-label="Ejercicios">
              {deHoy.ejercicios.slice(0, MAX_CHIPS).map((x, i) => <li key={i}>{nombreEjercicio(x.id)}</li>)}
              {deHoy.ejercicios.length > MAX_CHIPS && <li>y {deHoy.ejercicios.length - MAX_CHIPS} más</li>}
            </ul>
          )}
          <button type="button" className="boton bloque boton-empezar pulsable" disabled={deHoy.ejercicios.length === 0}
            onClick={() => empezar(deHoy)}>
            <Icono nombre="play" tam={18} /> Empezar entreno
          </button>
        </section>
      ) : (
        <section className="tarjeta hoy-descanso" aria-labelledby="rutina-hoy">
          <p className="hoy-rutina-ante">Rutina de hoy</p>
          <h2 id="rutina-hoy" className="hoy-rutina-nombre">Hoy descansas</h2>
          <p className="suave sin-margen">
            Descansar también es entrenar. Si te apetece moverte, empieza un entreno libre o elige una rutina.
          </p>
        </section>
      )}

      <div className="accesos">
        <button type="button" className="tarjeta acceso pulsable" onClick={() => empezar(null)}>
          <span className="acceso-icono" aria-hidden="true"><Icono nombre="mas" /></span>
          <b>Entreno libre</b>
          <small>Elige los ejercicios sobre la marcha</small>
        </button>
        <button type="button" className="tarjeta acceso pulsable" onClick={() => ir('progreso')}>
          <span className="acceso-icono" aria-hidden="true"><Icono nombre="progreso" /></span>
          <b>Progreso</b>
          <small>Récords y volumen</small>
        </button>
      </div>

      <button type="button" className="tarjeta resumen-sugerencias pulsable" onClick={() => ir('plan')}>
        <span className={`acceso-icono${sugerencias.length ? ' con-aviso' : ''}`} aria-hidden="true"><Icono nombre="grafica" /></span>
        <span className="resumen-sugerencias-texto">
          <b>
            {sugerencias.length
              ? `${sugerencias.length} ${sugerencias.length === 1 ? 'sugerencia' : 'sugerencias'} para ti`
              : 'Plan del próximo entreno'}
          </b>
          <small>
            {sugerencias.length
              ? sugerencias.slice(0, 2).map((s) => s.titulo).join(' · ')
              : analisis.conDatos
                ? 'Sin cambios por ahora: sigue con tus pesos'
                : 'Con un par de entrenos de cada rutina te propondré pesos y cambios'}
          </small>
        </span>
        <Icono nombre="adelante" tam={20} />
      </button>

      <div className="fila titulo-seccion">
        <h2 className="etiqueta">Rutinas</h2>
        <button type="button" className="enlace" onClick={() => ir('rutinas')}>
          Editar
        </button>
      </div>
      {estado.rutinas.length === 0 && (
        <p className="vacio-sesion tarjeta">No tienes rutinas. Crea una en «Editar».</p>
      )}
      <ul className="lista-limpia rutinas-lista">
        {estado.rutinas.map((r) => {
          const dias = estado.semana.flatMap((id, i) => (id === r.id ? [i] : []));
          return (
            <li key={r.id} className="tarjeta rutina-tarjeta">
              <div className="rutina-tarjeta-cabecera">
                <div className="rutina-tarjeta-titulos">
                  <h3 className="rutina-tarjeta-nombre">{r.nombre}</h3>
                  <p className="rutina-tarjeta-dias">{textoDias(dias)}</p>
                </div>
                <button type="button" className="boton secundario pildora pulsable" aria-label={`Empezar ${r.nombre}`}
                  disabled={r.ejercicios.length === 0} onClick={() => empezar(r)}>
                  <Icono nombre="play" tam={14} /> Empezar
                </button>
              </div>
              <p className="rutina-tarjeta-ejercicios">
                {r.ejercicios.length ? r.ejercicios.map((x) => nombreEjercicio(x.id)).join(', ') : 'Sin ejercicios'}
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
  const datos = [
    { nombre: 'Duración', valor: duracionTexto((sesion.fin ?? Date.now()) - sesion.inicio) },
    { nombre: 'Volumen', valor: `${entero(st.volumen)} kg` },
    { nombre: 'Series', valor: String(st.hechas) },
    { nombre: 'Récords', valor: String(st.records) },
  ];
  return (
    <>
      <Cabecera ante="Entreno guardado" titulo="¡Buen trabajo!" />
      <section className="tarjeta acento resumen-sesion aparecer" aria-labelledby="resumen-nombre">
        <h2 id="resumen-nombre" className="resumen-nombre">{sesion.nombre}</h2>
        <dl className="resumen-datos">
          {datos.map((d) => (
            <div key={d.nombre}>
              <dt>{d.nombre}</dt>
              <dd className="num">{d.valor}</dd>
            </div>
          ))}
        </dl>
      </section>
      {conRecord.length > 0 && (
        <section className="tarjeta" aria-labelledby="resumen-records">
          <h2 id="resumen-records" className="h3">Nuevos récords</h2>
          <ul className="lista lista-limpia aparecer-escalonado">
            {conRecord.map((ej, i) => {
              const mejor = ej.series
                .filter((x) => x.record)
                .reduce((a, x) => (unoRM(x.kg ?? 0, x.reps ?? 0) > unoRM(a.kg ?? 0, a.reps ?? 0) ? x : a));
              return (
                <li key={ej.id} className="fila fila-record" style={{ '--i': i + 3 } as CSSProperties}>
                  <span>{nombreEjercicio(ej.id)}</span>
                  <span className="record-detalle num">
                    {escribirNumero(mejor.kg ?? 0)} kg × {mejor.reps ?? 0}
                    <span className="insignia-pr">PR</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <button type="button" className="boton bloque pulsable" onClick={onHecho}>Hecho</button>
    </>
  );
}
