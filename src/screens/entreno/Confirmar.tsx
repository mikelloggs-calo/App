import { useId, useState, type ReactNode } from 'react';
import { Modal, useModal } from '../../components/Hoja.tsx';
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

/**
 * Diálogo modal nativo (<dialog>): atrapa el foco, se cierra con Escape o tocando el fondo.
 * Entra con un ligero escalado y sale desvaneciéndose; la acción se ejecuta al terminar de salir.
 */
export function Confirmar({ titulo, texto, si, no = 'Cancelar', peligro, onSi, onCerrar }: Omit<Pregunta, 'accion'> & {
  /** Se llama tras cerrar con «sí» (después de onCerrar). */
  onSi: () => void;
  /** Se llama siempre al terminar de cerrarse (sí, no, Escape o toque en el fondo). */
  onCerrar: () => void;
}) {
  const control = useModal(onCerrar);
  const { cerrar } = control;
  const idTitulo = useId();
  const idTexto = useId();
  return (
    <Modal control={control} tipo="alerta" aria-labelledby={idTitulo} aria-describedby={texto ? idTexto : undefined}>
      <h2 id={idTitulo} className="dialogo-titulo">{titulo}</h2>
      {texto && <p id={idTexto} className="dialogo-texto">{texto}</p>}
      <div className="dialogo-botones">
        <button type="button" className="boton secundario pulsable" onClick={() => cerrar()} autoFocus={peligro}>{no}</button>
        <button type="button" className={`boton pulsable${peligro ? ' boton-peligro' : ''}`} onClick={() => cerrar(onSi)}
          autoFocus={!peligro}>
          {si}
        </button>
      </div>
    </Modal>
  );
}

/** Devuelve el diálogo a renderizar (o null) y una función para preguntar. */
export function useConfirmar() {
  const [pregunta, setPregunta] = useState<Pregunta | null>(null);
  const dialogo = pregunta ? (
    <Confirmar {...pregunta} onCerrar={() => setPregunta(null)} onSi={pregunta.accion} />
  ) : null;
  return [dialogo, setPregunta] as const;
}
