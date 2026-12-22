import { useEffect, useMemo, useState } from 'react';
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
import { Sustitutos } from './Sustitutos.tsx';
import { VerCalentamiento, VerFicha } from './VerFicha.tsx';
import { estiramientosDe, tiempoCalentamiento as tiempo } from '../../data/calentamiento.ts';
import { analizar, pesosObjetivo, visibles } from '../../lib/sugerencias.ts';
import { sustituirEnRutina, sustituirEnSesion } from '../../lib/sustitutos.ts';
import { avisar } from '../../lib/avisos.ts';
import { prepararAudio, vibrar } from './sonido.ts';
import './entreno.css';

type CambioSesion = (s: Sesion, historial: Sesion[]) => Sesion;

/** Serie recién marcada por el usuario (solo ella anima el check, el tinte y el récord). */
type Recien = { ei: number; si: number } | null;

/** Registro de series de la sesión en curso. */
export function SesionActiva({ estado, actualizar, onTerminada }: PropsPantalla & { onTerminada: (s: Sesion) => void }) {
  const sesion = estado.sesion!;
  const ahora = useReloj(true);
  const [dialogo, preguntar] = useConfirmar();
  const [eligiendo, setEligiendo] = useState(false);
  const [recien, setRecien] = useState<Recien>(null);
  const [anadido, setAnadido] = useState<number | null>(null);
  const [cambiando, setCambiando] = useState<number | null>(null);
  const [viendo, setViendo] = useState<string | null>(null);
  /** Calentamiento abierto: de todo el entreno (null) o de un ejercicio (su índice). */
  const [calentando, setCalentando] = useState<{ ei: number | null } | null>(null);
  const st = estadisticas(sesion);
  // Peso propuesto hoy por ejercicio (sugerencias de subir o bajar que no hayas descartado).
  const { rutinas, semana, historial, sugerenciasOcultas } = estado;
  const objetivos = useMemo(
    () => pesosObjetivo(visibles(analizar({ rutinas, semana, historial }), sugerenciasOcultas)),
    [rutinas, semana, historial, sugerenciasOcultas],
  );
  const rutinaSesion = rutinas.find((r) => r.id === sesion.rutinaId);

  // Récord en la serie que se acaba de marcar: aviso para lectores de pantalla y vibración doble.
  const serieRecien = recien ? sesion.ejercicios[recien.ei]?.series[recien.si] : undefined;
  const ejRecien = recien ? sesion.ejercicios[recien.ei] : undefined;
  const esRecord = !!(serieRecien?.hecha && serieRecien.record);
  const aviso = esRecord && ejRecien && serieRecien
    ? `Nuevo récord personal en ${EJERCICIOS_POR_ID[ejRecien.id]?.nombre ?? ejRecien.id}: ${escribirNumero(serieRecien.kg ?? 0)} kilos por ${serieRecien.reps ?? 0}.`
    : '';
  useEffect(() => {
    if (esRecord) vibrar([14, 70, 24]);
  }, [esRecord, recien]);

  // Ejercicio recién añadido: lo llevamos a la vista.
  useEffect(() => {
    if (anadido == null) return;
    document.getElementById(`ejercicio-${anadido}`)?.scrollIntoView({ block: 'nearest' });
  }, [anadido]);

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
    if (marcando) {
      vibrar(10);
      setRecien({ ei, si });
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
    setRecien(null);
    setAnadido(null);
    cambiar((s) => quitarEjercicio(s, ei));
    // Sin preguntar: se puede deshacer, y lo devuelve a su sitio con las series que tuviera.
    avisar(`${nombre} quitado`, () => cambiar((s) => ({ ...s, ejercicios: s.ejercicios.toSpliced(ei, 0, ej) })));
  };

  const pct = st.total ? st.hechas / st.total : 0;

  return (
    <>
      <Cabecera ante={<span className="en-vivo"><span className="en-vivo-punto" aria-hidden="true" />Entreno en curso</span>}
        titulo={sesion.nombre}
        accion={<button type="button" className="boton pildora pulsable" onClick={terminar}>Terminar</button>} />

      <section className="marcador" aria-label="Resumen del entreno">
        <div className="marcador-dato">
          <small>Duración</small>
          <b className="num">{reloj((ahora - sesion.inicio) / 1000)}</b>
        </div>
        <div className="marcador-dato">
          <small>Volumen</small>
          <b className="num">{entero(st.volumen)}<span className="unidad"> kg</span></b>
        </div>
        <div className="marcador-dato">
          <small>Series</small>
          <b className="num">{st.hechas}<span className="unidad">/{st.total}</span></b>
        </div>
        <div className="marcador-pista" role="progressbar" aria-label="Series hechas" aria-valuemin={0}
          aria-valuemax={st.total} aria-valuenow={st.hechas}>
          <span style={{ transform: `scaleX(${pct})` }} />
        </div>
      </section>
      <p className="solo-lector" aria-live="polite">{aviso}</p>

      {st.hechas === 0 && sesion.ejercicios.length > 0 && (() => {
        const n = estiramientosDe(sesion.ejercicios.map((x) => x.id)).length;
        return n > 0 && (
          <button type="button" className="tarjeta acceso pulsable calentamiento-acceso" onClick={() => setCalentando({ ei: null })}>
            <span className="calentamiento-icono" aria-hidden="true"><Icono nombre="calentar" tam={22} /></span>
            <span className="calentamiento-acceso-texto">
              <b>Calentamiento</b>
              <small>{n === 1 ? '1 estiramiento dinámico' : `${n} estiramientos dinámicos`} · {tiempo(n)}</small>
            </span>
            <Icono nombre="adelante" tam={18} />
          </button>
        );
      })()}

      {sesion.ejercicios.length === 0 && (
        <div className="vacio-sesion">
          <span className="vacio-icono" aria-hidden="true"><Icono nombre="entreno" tam={28} /></span>
          <p>Aún no hay ejercicios. Añade el primero desde la biblioteca.</p>
        </div>
      )}

      {sesion.ejercicios.map((ej, ei) => (
        <TarjetaEjercicio key={`${ej.id}-${ei}`} ej={ej} ei={ei} historial={estado.historial}
          nuevo={anadido === ei}
          recien={recien?.ei === ei ? recien.si : null}
          onEditar={(si, cambio) => cambiar((s, h) => editarSerie(s, ei, si, cambio, h))}
          onAlternar={(si) => alternar(ei, si)}
          onAnadirSerie={() => cambiar((s) => anadirSerie(s, ei))}
          onQuitarSerie={() => cambiar((s) => quitarSerie(s, ei))}
          objetivo={objetivos[ej.id]}
          onCambiar={() => setCambiando(ei)}
          onVer={() => setViendo(ej.id)}
          onCalentar={() => setCalentando({ ei })}
          onQuitar={() => quitar(ei, ej)} />
      ))}

      <button type="button" className="boton borde bloque pulsable anadir-ejercicio" onClick={() => setEligiendo(true)}>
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
            setAnadido(sesion.ejercicios.length);
            cambiar((s, h) => anadirEjercicio(s, id, h));
          }} />
      )}
      {cambiando != null && sesion.ejercicios[cambiando] && (() => {
        const actual = sesion.ejercicios[cambiando].id;
        return (
          <Sustitutos ejercicioId={actual} historial={estado.historial}
            excluir={sesion.ejercicios.map((x) => x.id)}
            rutina={rutinaSesion?.ejercicios.some((x) => x.id === actual) ? rutinaSesion.nombre : undefined}
            onCerrar={() => setCambiando(null)}
            onElegir={(nuevoId, tambienRutina) => {
              const ei = cambiando;
              setRecien(null);
              setAnadido(sesion.ejercicios[ei].series.some((x) => x.hecha) ? ei + 1 : ei);
              cambiar(
                (s, h) => sustituirEnSesion(s, ei, nuevoId, h),
                (e) => (tambienRutina && rutinaSesion
                  ? { rutinas: e.rutinas.map((r) => (r.id === rutinaSesion.id ? sustituirEnRutina(r, actual, nuevoId) : r)) }
                  : {}),
              );
            }} />
        );
      })()}
      {viendo && <VerFicha ejercicioId={viendo} onCerrar={() => setViendo(null)} />}
      {calentando && (() => {
        const ej = calentando.ei != null ? sesion.ejercicios[calentando.ei] : null;
        const kg = ej ? Math.max(0, ...ej.series.map((x) => x.kg ?? 0)) : 0;
        return (
          <VerCalentamiento ejercicioIds={ej ? [ej.id] : sesion.ejercicios.map((x) => x.id)} kg={kg > 0 ? kg : null}
            historial={estado.historial} onCerrar={() => setCalentando(null)} />
        );
      })()}
      {dialogo}
    </>
  );
}

const idCampo = (ei: number, si: number, campo: 'kg' | 'reps') => `serie-${ei}-${si}-${campo}`;

const anterior = (s?: Serie) => (s ? `${escribirNumero(s.kg ?? 0)} × ${s.reps ?? 0}` : '');

/** Check que se dibuja al marcar la serie (trazo con pathLength 1 para animar el dibujo). */
function CheckDibujado() {
  return (
    <svg className="check-trazo" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7" pathLength={1} />
    </svg>
  );
}

function TarjetaEjercicio({ ej, ei, historial, nuevo, recien, objetivo, onEditar, onAlternar, onAnadirSerie, onQuitarSerie, onCambiar, onQuitar, onVer, onCalentar }: {
  ej: EjercicioSesion;
  ei: number;
  historial: Sesion[];
  /** Se acaba de añadir: entra con animación. */
  nuevo: boolean;
  /** Índice de la serie recién marcada en este ejercicio (o null). */
  recien: number | null;
  onEditar: (si: number, cambio: Partial<Pick<Serie, 'kg' | 'reps'>>) => void;
  onAlternar: (si: number) => void;
  onAnadirSerie: () => void;
  onQuitarSerie: () => void;
  /** Peso propuesto hoy (sugerencia de subir o bajar). */
  objetivo?: number;
  onCambiar: () => void;
  onQuitar: () => void;
  /** Abre la ficha de cómo se hace. */
  onVer: () => void;
  /** Abre su calentamiento (estiramientos y series de aproximación). */
  onCalentar: () => void;
}) {
  const info = EJERCICIOS_POR_ID[ej.id];
  const nombre = info?.nombre ?? ej.id;
  const previas = seriesAnteriores(historial, ej.id);
  const idTitulo = `ejercicio-${ei}`;
  const hechas = ej.series.filter((s) => s.hecha).length;
  const completo = hechas === ej.series.length && hechas > 0;
  const ultimoPeso = previas.reduce((a, s) => Math.max(a, s.kg ?? 0), 0);
  const diferencia = objetivo != null && ultimoPeso > 0 ? objetivo - ultimoPeso : 0;
  return (
    <section className={`tarjeta ejercicio-sesion${nuevo ? ' aparecer' : ''}${completo ? ' completo' : ''}`} aria-labelledby={idTitulo}>
      <div className="ejercicio-cabecera">
        <div className="ejercicio-titulos">
          <h2 id={idTitulo} className="ejercicio-nombre">
            <button type="button" className="nombre-boton" onClick={onVer}>
              {nombre}<span className="solo-lector">: cómo se hace</span>
              <span className="nombre-info" aria-hidden="true"><Icono nombre="info" tam={15} /></span>
            </button>
          </h2>
          <p className="ejercicio-meta">
            {info?.musculo}{info ? ` · Descanso ${reloj(info.descanso)}` : ''}{info?.corporal ? ' · kg = lastre' : ''}
          </p>
          <div className="ejercicio-etiquetas">
          <span className="ejercicio-cuenta num" aria-label={`${hechas} de ${ej.series.length} series hechas`}>
            {hechas}/{ej.series.length}
          </span>
          {hechas === 0 && (
            <button type="button" className="calentar-enlace" onClick={onCalentar}>
              <Icono nombre="calentar" tam={14} /> Calentar<span className="solo-lector"> antes de {nombre}</span>
            </button>
          )}
          {objetivo != null && diferencia !== 0 && (
            <p className={`ejercicio-objetivo ${diferencia > 0 ? 'sube' : 'baja'}`}>
              <Icono nombre={diferencia > 0 ? 'sube' : 'baja'} tam={14} grosor={2.5} />
              Hoy: {escribirNumero(objetivo)} kg ({diferencia > 0 ? '+' : '−'}{escribirNumero(Math.abs(diferencia))} kg)
            </p>
          )}
          </div>
        </div>
        <button type="button" className="icono-boton suave" aria-label={`Cambiar ${nombre} por otro ejercicio`} onClick={onCambiar}>
          <Icono nombre="cambiar" tam={20} />
        </button>
        <button type="button" className="icono-boton suave" aria-label={`Quitar ${nombre}`} onClick={onQuitar}>
          <Icono nombre="papelera" tam={20} />
        </button>
      </div>

      <div className="series-tabla series-cabecera" aria-hidden="true">
        <span className="centro">Serie</span><span>Anterior</span><span className="centro">{info?.corporal ? '+kg' : 'kg'}</span>
        <span className="centro">Reps</span><span className="centro"><Icono nombre="check" tam={14} grosor={3} /></span>
      </div>
      <ol className="lista-limpia series-lista">
        {ej.series.map((s, si) => {
          const prev = previas[si];
          const n = si + 1;
          const esRecien = recien === si;
          return (
            <li key={si} className={`series-tabla serie-fila${s.hecha ? ' hecha' : ''}${esRecien ? ' recien' : ''}${s.record ? ' con-record' : ''}`}>
              <span className="serie-numero num">
                {n}
                {s.record && (
                  <span className="insignia-pr" role="img" aria-label="Récord personal">PR</span>
                )}
              </span>
              {prev ? (
                <button type="button" className="serie-anterior num"
                  aria-label={`Usar la anterior: ${escribirNumero(prev.kg ?? 0)} kilos por ${prev.reps ?? 0} repeticiones`}
                  onClick={() => onEditar(si, { kg: prev.kg, reps: prev.reps })}>
                  {anterior(prev)}
                </button>
              ) : (
                <span className="serie-anterior vacia" aria-label="Sin datos anteriores">—</span>
              )}
              <CampoNumero id={idCampo(ei, si, 'kg')} className="serie-campo" decimal valor={s.kg}
                etiqueta={`${nombre}, serie ${n}, kilos`} siguiente={idCampo(ei, si, 'reps')}
                sugerencia={escribirNumero(prev?.kg) || undefined} onCambio={(kg) => onEditar(si, { kg })} />
              <CampoNumero id={idCampo(ei, si, 'reps')} className="serie-campo" valor={s.reps}
                etiqueta={`${nombre}, serie ${n}, repeticiones`}
                sugerencia={prev?.reps != null ? String(prev.reps) : undefined} onCambio={(reps) => onEditar(si, { reps })} />
              <button type="button" className="serie-check" aria-pressed={s.hecha} aria-label={`Serie ${n} hecha`}
                onClick={() => onAlternar(si)}>
                <span className="check-caja"><CheckDibujado /></span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="ejercicio-pie">
        <button type="button" className="boton secundario pulsable anadir-serie" onClick={onAnadirSerie}>
          <Icono nombre="mas" tam={18} /> Añadir serie
        </button>
        {ej.series.length > 1 && (
          <button type="button" className="icono-boton quitar-serie" aria-label={`Quitar la última serie de ${nombre}`}
            onClick={onQuitarSerie}>
            <Icono nombre="menos" tam={20} />
          </button>
        )}
      </div>
    </section>
  );
}
