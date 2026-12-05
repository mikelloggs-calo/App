import { useEffect, useState, type CSSProperties } from 'react';
import { Icono } from '../../components/comunes.tsx';
import { ajustarDescanso, progresoDescanso } from '../../lib/entreno.ts';
import { reloj, useReloj } from '../../lib/estado.ts';
import type { Pestana, PropsPantalla } from '../tipos.ts';
import { avisarFinDescanso } from './sonido.ts';
import './entreno.css';

/** Si el descanso terminó hace más de esto (p. ej. con la app cerrada), no pitamos al volver. */
const MARGEN_AVISO = 10_000;
/** En los últimos segundos el contador cambia de color para avisar de que toca volver. */
const ULTIMOS = 5;

/**
 * Se muestra encima de la barra de pestañas:
 * - en la pestaña Entreno, el temporizador de descanso (si hay uno en marcha);
 * - en el resto, un aviso "Entreno en curso" que lleva a la sesión.
 * Devuelve null si no hay sesión activa.
 */
export default function BarraSesion({ estado, actualizar, ir, pestana }: PropsPantalla & { pestana: Pestana | null }) {
  const { sesion, descansoFin, descansoTotal } = estado;
  const activa = sesion != null;
  const ahora = useReloj(activa);

  // Fin del descanso: programado al milisegundo (el reloj solo late cada segundo).
  useEffect(() => {
    if (descansoFin == null) return;
    const terminar = () => {
      if (activa && Date.now() - descansoFin < MARGEN_AVISO) avisarFinDescanso();
      actualizar((e) => (e.descansoFin === descansoFin ? { descansoFin: null } : {}));
    };
    const falta = descansoFin - Date.now();
    if (falta <= 0) {
      terminar();
      return;
    }
    const t = setTimeout(terminar, falta);
    return () => clearTimeout(t);
  }, [descansoFin, activa, actualizar]);

  if (!sesion) return null;
  const { segundos, fraccion } = progresoDescanso(descansoFin, descansoTotal, ahora);
  const descansando = segundos > 0;

  if (pestana === 'entreno') {
    if (!descansando || descansoFin == null) return null;
    const ajustar = (delta: number) =>
      actualizar((e) => (e.descansoFin == null ? {} : ajustarDescanso(e.descansoFin, e.descansoTotal, delta, Date.now())));
    return (
      <section className={`panel-descanso${segundos <= ULTIMOS ? ' acabando' : ''}`} aria-label="Descanso entre series">
        <PistaDescanso key={`${descansoFin}-${descansoTotal}`} fin={descansoFin} total={descansoTotal} fraccion={fraccion} />
        <div className="panel-descanso-fila">
          <div className="descanso-reloj">
            <small>Descanso</small>
            <b className="num" role="timer" aria-label={`Quedan ${reloj(segundos)} de descanso`}>{reloj(segundos)}</b>
          </div>
          <div className="descanso-botones">
            <button type="button" className="pulsable" aria-label="Quitar 15 segundos" onClick={() => ajustar(-15)}>−15</button>
            <button type="button" className="pulsable" aria-label="Añadir 15 segundos" onClick={() => ajustar(15)}>+15</button>
            <button type="button" className="pulsable saltar" onClick={() => actualizar({ descansoFin: null })}>Saltar</button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <button type="button" className="aviso-en-curso pulsable" onClick={() => ir('entreno')}>
      <span className="aviso-en-curso-texto">
        <span className="en-vivo-punto" aria-hidden="true" />
        <span className="aviso-en-curso-nombre">{sesion.nombre}</span>
        <span className="num aviso-en-curso-tiempo">{reloj((ahora - sesion.inicio) / 1000)}</span>
      </span>
      <span className="aviso-en-curso-derecha">
        {descansando && (
          <span className="num aviso-en-curso-descanso">
            <Icono nombre="reloj" tam={14} />
            <span className="solo-lector">Descanso:</span> {reloj(segundos)}
          </span>
        )}
        <span className="solo-lector">Volver al entreno en curso</span>
        <Icono nombre="adelante" tam={18} />
      </span>
    </button>
  );
}

/**
 * Barra que se vacía durante el descanso. La animación (transform: scaleX, lineal porque representa
 * tiempo) la hace el compositor de principio a fin; se reinicia con `key` al ajustar el descanso.
 * Con reduced-motion no hay animación y la barra salta cada segundo con `--ahora`.
 */
function PistaDescanso({ fin, total, fraccion }: { fin: number; total: number; fraccion: number }) {
  const [inicio] = useState(() => {
    const t = Date.now();
    return { desde: progresoDescanso(fin, total, t).fraccion, ms: Math.max(0, fin - t) };
  });
  const estilo = {
    '--desde': inicio.desde,
    '--ahora': fraccion,
    animationDuration: `${inicio.ms}ms`,
  } as CSSProperties;
  return (
    <div className="pista-descanso" aria-hidden="true">
      <span style={estilo} />
    </div>
  );
}
