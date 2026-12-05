import { useEffect } from 'react';
import { Barra, Icono } from '../../components/comunes.tsx';
import { reloj, useReloj } from '../../lib/estado.ts';
import type { Pestana, PropsPantalla } from '../tipos.ts';
import { avisarFinDescanso } from './sonido.ts';
import './entreno.css';

/** Si el descanso terminó hace más de esto (p. ej. con la app cerrada), no pitamos al volver. */
const MARGEN_AVISO = 10_000;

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
  const restante = descansoFin != null ? Math.max(0, descansoFin - ahora) : 0;
  const descansando = restante > 0;

  if (pestana === 'entreno') {
    if (!descansando || descansoFin == null) return null;
    const segundos = Math.ceil(restante / 1000);
    const total = Math.max(descansoTotal, segundos, 1);
    const ajustar = (delta: number) =>
      actualizar((e) => {
        if (e.descansoFin == null) return {};
        const fin = Math.max(Date.now(), e.descansoFin + delta * 1000);
        return { descansoFin: fin, descansoTotal: Math.max(15, e.descansoTotal + delta) };
      });
    return (
      <section className="descanso" aria-label="Descanso entre series">
        <div className="fila">
          <div className="descanso-tiempo">
            <small>Descanso</small>
            <b className="num" role="timer" aria-label={`Quedan ${reloj(segundos)} de descanso`}>{reloj(segundos)}</b>
          </div>
          <div className="fila-inicio">
            <button type="button" aria-label="Quitar 15 segundos" onClick={() => ajustar(-15)}>−15 s</button>
            <button type="button" aria-label="Añadir 15 segundos" onClick={() => ajustar(15)}>+15 s</button>
            <button type="button" className="claro" onClick={() => actualizar({ descansoFin: null })}>Saltar</button>
          </div>
        </div>
        <Barra pct={(segundos / total) * 100} />
      </section>
    );
  }

  return (
    <button type="button" className="en-curso" onClick={() => ir('entreno')}>
      <span className="fila-inicio en-curso-texto">
        <span className="punto-vivo" aria-hidden="true" />
        <span className="en-curso-nombre">Entreno en curso · {sesion.nombre}</span>
        <span className="num">&nbsp;· {reloj((ahora - sesion.inicio) / 1000)}</span>
      </span>
      <span className="fila-inicio en-curso-derecha">
        {descansando && (
          <span className="num en-curso-descanso">
            <Icono nombre="reloj" tam={14} />
            <span className="solo-lector">Descanso:</span> {reloj(Math.ceil(restante / 1000))}
          </span>
        )}
        <span className="chevron-derecha" aria-hidden="true"><Icono nombre="atras" tam={18} /></span>
      </span>
    </button>
  );
}
