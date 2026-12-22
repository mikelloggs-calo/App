import { useEffect, useRef, useState, useSyncExternalStore, type TouchEvent } from 'react';
import { avisoActual, quitarAviso, suscribirAvisos, type Aviso } from '../lib/avisos.ts';

const DURA = 5000;
const SALIDA = 220;

/** Aviso flotante encima de la barra de pestañas. Se va solo, deslizándolo hacia abajo o al deshacer. */
export function Avisos() {
  const aviso = useSyncExternalStore(suscribirAvisos, avisoActual, avisoActual);
  // El último se queda montado mientras sale. Al llegar otro se reutiliza el mismo elemento: no salta.
  const [visto, setVisto] = useState<Aviso | null>(aviso);
  if (aviso && aviso !== visto) setVisto(aviso);
  useEffect(() => {
    if (aviso || !visto) return;
    const t = setTimeout(() => setVisto(null), SALIDA);
    return () => clearTimeout(t);
  }, [aviso, visto]);

  // La cuenta atrás se para si la app pasa a segundo plano: que no se pierda sin haberlo leído.
  useEffect(() => {
    if (!aviso) return;
    let t = 0;
    const contar = () => {
      clearTimeout(t);
      if (!document.hidden) t = window.setTimeout(() => quitarAviso(aviso.id), DURA);
    };
    contar();
    document.addEventListener('visibilitychange', contar);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', contar);
    };
  }, [aviso]);

  const inicioY = useRef(0);
  const mover = (e: TouchEvent<HTMLDivElement>) => {
    const y = Math.max(-6, e.touches[0].clientY - inicioY.current);
    e.currentTarget.style.transition = 'none';
    e.currentTarget.style.transform = `translateY(${y}px)`;
  };
  const soltar = (e: TouchEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const y = e.changedTouches[0].clientY - inicioY.current;
    el.style.transition = '';
    el.style.transform = '';
    if (y > 18) quitarAviso();
  };

  return (
    <div className="avisos" role="status" aria-live="polite">
      {visto && (
        <div className="aviso-flotante" data-fuera={aviso ? undefined : ''}
          onTouchStart={(e) => { inicioY.current = e.touches[0].clientY; }} onTouchMove={mover} onTouchEnd={soltar} onTouchCancel={soltar}>
          <span>{visto.texto}</span>
          {visto.deshacer && (
            <button type="button" onClick={() => { visto.deshacer?.(); quitarAviso(visto.id); }}>Deshacer</button>
          )}
        </div>
      )}
    </div>
  );
}
