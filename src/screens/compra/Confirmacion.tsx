import { useEffect, useId, useRef } from 'react';

/** Confirmación en línea (sin ventana emergente) para acciones que borran datos. */
export default function Confirmacion({ texto, si, onSi, onNo }: {
  texto: string;
  si: string;
  onSi: () => void;
  onNo: () => void;
}) {
  const id = useId();
  const cancelar = useRef<HTMLButtonElement>(null);
  useEffect(() => cancelar.current?.focus(), []);
  return (
    <div className="cp-confirmar" role="alertdialog" aria-labelledby={id}
      onKeyDown={(e) => e.key === 'Escape' && onNo()}>
      <p id={id}>{texto}</p>
      <div className="rejilla-2">
        <button ref={cancelar} type="button" className="boton secundario" onClick={onNo}>Cancelar</button>
        <button type="button" className="boton cp-peligro" onClick={onSi}>{si}</button>
      </div>
    </div>
  );
}
