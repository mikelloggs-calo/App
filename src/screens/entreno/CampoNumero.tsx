import { useState } from 'react';
import { escribirNumero, leerNumero } from '../../lib/entreno.ts';

const PATRON_DECIMAL = /^\d{0,4}([.,]\d{0,2})?$/;
const PATRON_ENTERO = /^\d{0,4}$/;

/**
 * Campo numérico que respeta lo que se está escribiendo ("72," no se convierte en "72")
 * y avisa del valor leído en cada cambio (null si está vacío).
 */
export function CampoNumero({ id, valor, onCambio, decimal = false, etiqueta, sugerencia }: {
  id?: string;
  valor: number | null;
  onCambio: (n: number | null) => void;
  decimal?: boolean;
  etiqueta: string;
  sugerencia?: string;
}) {
  const [texto, setTexto] = useState(() => escribirNumero(valor));
  const [previo, setPrevio] = useState(valor);
  if (valor !== previo) {
    // El valor ha cambiado desde fuera (p. ej. "usar anterior"): sincronizamos el texto.
    setPrevio(valor);
    if (leerNumero(texto) !== valor) setTexto(escribirNumero(valor));
  }
  return (
    <input
      id={id}
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      enterKeyHint="done"
      autoComplete="off"
      aria-label={etiqueta}
      className="num"
      value={texto}
      placeholder={sugerencia}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const t = e.currentTarget.value.replace(/\s/g, '');
        if (!(decimal ? PATRON_DECIMAL : PATRON_ENTERO).test(t)) return;
        setTexto(t);
        const n = leerNumero(t);
        setPrevio(n);
        onCambio(n);
      }}
    />
  );
}
