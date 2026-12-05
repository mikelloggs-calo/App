import { useState } from 'react';
import { Cabecera, Icono } from '../../components/comunes.tsx';
import { EJERCICIOS_POR_ID } from '../../data/ejercicios.ts';
import {
  anadirEjercicio, anadirSerie, cerrarSesion, editarSerie, escribirNumero, estadisticas, marcarSerie,
  quitarEjercicio, quitarSerie, seriesAnteriores, type EjercicioSesion, type Serie, type Sesion,
} from '../../lib/entreno.ts';
import { entero, reloj, useReloj, type Estado } from '../../lib/estado.ts';
import type { PropsPantalla } from '../tipos.ts';
import { CampoNumero } from './CampoNumero.tsx';
import { useConfirmar } from './Confirmar.tsx';
import { SelectorEjercicio } from './SelectorEjercicio.tsx';
import { prepararAudio } from './sonido.ts';
import './entreno.css';

type CambioSesion = (s: Sesion, historial: Sesion[]) => Sesion;

/** Registro de series de la sesión en curso. */
export function SesionActiva({ estado, actualizar, onTerminada }: PropsPantalla & { onTerminada: (s: Sesion) => void }) {
  const sesion = estado.sesion!;
  const ahora = useReloj(true);
  const [dialogo, preguntar] = useConfirmar();
  const [eligiendo, setEligiendo] = useState(false);
  const st = estadisticas(sesion);

  /** Aplica un cambio sobre la sesión más reciente (evita pisar cambios si hay varios seguidos). */
  const cambiar = (f: CambioSesion, extra?: (e: Estado) => Partial<Estado>) =>
    actualizar((e) => (e.sesion ? { sesion: f(e.sesion, e.historial), ...extra?.(e) } : {}));

  const alternar = (ei: number, si: number) => {
    prepararAudio();
    const serie = sesion.ejercicios[ei].series[si];
    const marcando = !serie.hecha;
    const ej = sesion.ejercicios[ei];
    if (marcando && serie.reps == null && seriesAnteriores(estado.historial, ej.id)[si]?.reps == null) {
      // Sin repeticiones no hay serie que guardar: llevamos al campo para rellenarlo.
      document.getElementById(idCampo(ei, si, 'reps'))?.focus();
      return;
    }
    const descanso = EJERCICIOS_POR_ID[ej.id]?.descanso ?? 90;
    cambiar(
      (s, h) => {
        // Si la serie está vacía, la rellenamos con lo de la última vez antes de marcarla.
        const actual = s.ejercicios[ei]?.series[si];
        if (!actual) return s;
        if (!actual.hecha) {
          const prev = seriesAnteriores(h, s.ejercicios[ei].id)[si];
          const cambio: Partial<Serie> = {};
          if (actual.kg == null && prev?.kg != null) cambio.kg = prev.kg;
          if (actual.reps == null && prev?.reps != null) cambio.reps = prev.reps;
          if (Object.keys(cambio).length) s = editarSerie(s, ei, si, cambio, h);
        }
        return marcarSerie(s, ei, si, h);
      },
      () => (marcando ? { descansoFin: Date.now() + descanso * 1000, descansoTotal: descanso } : {}),
    );
  };

  const terminar = () => {
    if (st.hechas === 0) {
      preguntar({
        titulo: 'No has hecho ninguna serie',
        texto: 'Si terminas ahora no se guardará nada. ¿Quieres descartar este entreno?',
        si: 'Descartar entreno', no: 'Seguir entrenando', peligro: true,
        accion: descartar,
      });
      return;
    }
    const guardar = () => {
      const cerrada = cerrarSesion(sesion, Date.now());
      if (!cerrada) return;
      actualizar((e) => ({ historial: [...e.historial, cerrada], sesion: null, descansoFin: null }));
      onTerminada(cerrada);
    };
    const faltan = st.total - st.hechas;
    if (faltan > 0)
      preguntar({
        titulo: '¿Terminar el entreno?',
        texto: `Te ${faltan === 1 ? 'queda 1 serie' : `quedan ${faltan} series`} sin marcar. Solo se guardarán las series hechas.`,
        si: 'Terminar', no: 'Seguir entrenando',
        accion: guardar,
      });
    else guardar();
  };

  function descartar() {
    actualizar({ sesion: null, descansoFin: null });
  }

  const quitar = (ei: number, ej: EjercicioSesion) => {
    const nombre = EJERCICIOS_POR_ID[ej.id]?.nombre ?? 'este ejercicio';
    const hacer = () => cambiar((s) => quitarEjercicio(s, ei));
    if (ej.series.some((x) => x.hecha))
      preguntar({
        titulo: `¿Quitar ${nombre}?`,
        texto: 'Ya tiene series hechas y se perderán.',
        si: 'Quitar', peligro: true, accion: hacer,
      });
    else hacer();
  };

  return (
    <>
      <Cabecera ante="Entreno en curso" titulo={sesion.nombre}
        accion={<button type="button" className="boton pildora" onClick={terminar}>Terminar</button>} />

      <div className="rejilla-3 resumen-vivo" aria-label="Resumen del entreno">
        <div className="caja">
          <small className="suave">Duración</small>
          <b className="num">{reloj((ahora - sesion.inicio) / 1000)}</b>
        </div>
        <div className="caja">
          <small className="suave">Volumen</small>
          <b className="num">{entero(st.volumen)} kg</b>
        </div>
        <div className="caja">
          <small className="suave">Series</small>
          <b className="num">{st.hechas}/{st.total}</b>
        </div>
      </div>

      {sesion.ejercicios.length === 0 && (
        <p className="vacio">Aún no hay ejercicios. Añade el primero desde la biblioteca.</p>
      )}

      {sesion.ejercicios.map((ej, ei) => (
        <TarjetaEjercicio key={`${ej.id}-${ei}`} ej={ej} ei={ei} historial={estado.historial}
          onEditar={(si, cambio) => cambiar((s, h) => editarSerie(s, ei, si, cambio, h))}
          onAlternar={(si) => alternar(ei, si)}
          onAnadirSerie={() => cambiar((s) => anadirSerie(s, ei))}
          onQuitarSerie={() => cambiar((s) => quitarSerie(s, ei))}
          onQuitar={() => quitar(ei, ej)} />
      ))}

      <button type="button" className="boton borde bloque" onClick={() => setEligiendo(true)}>
        <Icono nombre="mas" tam={20} /> Añadir ejercicio
      </button>
      <button type="button" className="boton peligro bloque"
        onClick={() => preguntar({
          titulo: '¿Descartar el entreno?',
          texto: 'Se borrarán todas las series de esta sesión y no quedará en el historial.',
          si: 'Descartar', no: 'Seguir entrenando', peligro: true, accion: descartar,
        })}>
        Descartar entreno
      </button>

      {eligiendo && (
        <SelectorEjercicio yaAnadidos={sesion.ejercicios.map((x) => x.id)} onCerrar={() => setEligiendo(false)}
          onElegir={(id) => {
            cambiar((s, h) => anadirEjercicio(s, id, h));
            setEligiendo(false);
          }} />
      )}
      {dialogo}
    </>
  );
}

const idCampo = (ei: number, si: number, campo: 'kg' | 'reps') => `serie-${ei}-${si}-${campo}`;

const anterior = (s?: Serie) => (s ? `${escribirNumero(s.kg ?? 0)} × ${s.reps ?? 0}` : '');

function TarjetaEjercicio({ ej, ei, historial, onEditar, onAlternar, onAnadirSerie, onQuitarSerie, onQuitar }: {
  ej: EjercicioSesion;
  ei: number;
  historial: Sesion[];
  onEditar: (si: number, cambio: Partial<Pick<Serie, 'kg' | 'reps'>>) => void;
  onAlternar: (si: number) => void;
  onAnadirSerie: () => void;
  onQuitarSerie: () => void;
  onQuitar: () => void;
}) {
  const info = EJERCICIOS_POR_ID[ej.id];
  const nombre = info?.nombre ?? ej.id;
  const previas = seriesAnteriores(historial, ej.id);
  const idTitulo = `ejercicio-${ei}`;
  return (
    <section className="tarjeta ejercicio" aria-labelledby={idTitulo}>
      <div className="fila">
        <div style={{ minWidth: 0 }}>
          <h2 id={idTitulo} className="h3">{nombre}</h2>
          <p className="suave pequeno sin-margen">
            {info?.musculo}{info ? ` · Descanso ${reloj(info.descanso)}` : ''}{info?.corporal ? ' · kg = lastre' : ''}
          </p>
        </div>
        <button type="button" className="icono-boton suave" aria-label={`Quitar ${nombre}`} onClick={onQuitar}>
          <Icono nombre="papelera" tam={20} />
        </button>
      </div>

      <div className="tabla-series cabecera" aria-hidden="true">
        <span>Serie</span><span>Anterior</span><span className="centro">{info?.corporal ? '+kg' : 'kg'}</span>
        <span className="centro">Reps</span><span className="centro"><Icono nombre="check" tam={14} grosor={3} /></span>
      </div>
      <ol className="lista-limpia series">
        {ej.series.map((s, si) => {
          const prev = previas[si];
          const n = si + 1;
          return (
            <li key={si} className={`tabla-series serie${s.hecha ? ' hecha' : ''}`}>
              <span className="numero-serie num">
                {n}
                {s.record && <span className="record pr" aria-label="récord personal">PR</span>}
              </span>
              {prev ? (
                <button type="button" className="anterior num" aria-label={`Usar la anterior: ${anterior(prev).replace('×', 'kg por')} repeticiones`}
                  onClick={() => onEditar(si, { kg: prev.kg, reps: prev.reps })}>
                  {anterior(prev)}
                </button>
              ) : (
                <span className="anterior suave" aria-label="Sin datos anteriores">—</span>
              )}
              <CampoNumero id={idCampo(ei, si, 'kg')} decimal valor={s.kg} etiqueta={`${nombre}, serie ${n}, kilos`}
                sugerencia={escribirNumero(prev?.kg) || undefined} onCambio={(kg) => onEditar(si, { kg })} />
              <CampoNumero id={idCampo(ei, si, 'reps')} valor={s.reps} etiqueta={`${nombre}, serie ${n}, repeticiones`}
                sugerencia={prev?.reps != null ? String(prev.reps) : undefined} onCambio={(reps) => onEditar(si, { reps })} />
              <button type="button" className="boton-check" aria-pressed={s.hecha} aria-label={`Serie ${n} hecha`}
                onClick={() => onAlternar(si)}>
                <span className="check"><Icono nombre="check" tam={18} grosor={3} /></span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="fila">
        <button type="button" className="enlace" onClick={onAnadirSerie}>
          <Icono nombre="mas" tam={18} /> Añadir serie
        </button>
        {ej.series.length > 1 && (
          <button type="button" className="enlace quitar-serie" onClick={onQuitarSerie}>Quitar última serie</button>
        )}
      </div>
    </section>
  );
}
