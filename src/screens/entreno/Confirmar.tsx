import { useEffect, useRef, useState, type ReactNode } from 'react';
import './entreno.css';

export interface Pregunta {
  titulo: string;
  texto?: ReactNode;
  si: string;
  no?: string;
  /** El botón de confirmar se pinta en rojo (acciones destructivas). */
  peligro?: boolean;
  accion: () => void;
}

/** Diálogo modal nativo (<dialog>): atrapa el foco y se cierra con Escape. */
export function Confirmar({ titulo, texto, si, no = 'Cancelar', peligro, onSi, onNo }: Omit<Pregunta, 'accion'> & {
  onSi: () => void; onNo: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal?.();
    return () => d?.close?.();
  }, []);
  return (
    <dialog ref={ref} className="dialogo" aria-labelledby="dialogo-titulo" onCancel={(e) => { e.preventDefault(); onNo(); }}>
      <h2 id="dialogo-titulo" className="h2">{titulo}</h2>
      {texto && <p className="suave dialogo-texto">{texto}</p>}
      <div className="dialogo-botones">
        <button type="button" className="boton secundario" onClick={onNo} autoFocus={peligro}>{no}</button>
        <button type="button" className={`boton${peligro ? ' rojo' : ''}`} onClick={onSi} autoFocus={!peligro}>{si}</button>
      </div>
    </dialog>
  );
}

/** Devuelve el diálogo a renderizar (o null) y una función para preguntar. */
export function useConfirmar() {
  const [pregunta, setPregunta] = useState<Pregunta | null>(null);
  const dialogo = pregunta ? (
    <Confirmar {...pregunta} onNo={() => setPregunta(null)}
      onSi={() => { setPregunta(null); pregunta.accion(); }} />
  ) : null;
  return [dialogo, setPregunta] as const;
}
