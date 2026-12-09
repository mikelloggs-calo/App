import { useId } from 'react';
import { EJERCICIOS_POR_ID } from '../../data/ejercicios.ts';
import type { Sesion } from '../../lib/entreno.ts';
import { salto } from '../../lib/sugerencias.ts';
import { Calentamiento } from './Calentamiento.tsx';
import { useDialogoAnimado } from './movimiento.ts';
import './entreno.css';

/**
 * Hoja de calentamiento. Con varios ejercicios: el general del entreno (estiramientos sin
 * repetir). Con uno: sus estiramientos y sus series de aproximación con el peso de hoy.
 */
export default function HojaCalentamiento({ ejercicioIds, kg, historial, onCerrar }: {
  ejercicioIds: string[];
  /** Peso de trabajo de hoy (si es un solo ejercicio). */
  kg?: number | null;
  historial: Sesion[];
  onCerrar: () => void;
}) {
  const { props, cerrar } = useDialogoAnimado(onCerrar);
  const idTitulo = useId();
  const uno = ejercicioIds.length === 1 ? ejercicioIds[0] : null;
  const titulo = uno ? `Calentar: ${EJERCICIOS_POR_ID[uno]?.nombre ?? uno}` : 'Calentamiento';
  return (
    <dialog {...props} className="hoja-entreno ficha" aria-labelledby={idTitulo}>
      <div className="hoja-cabecera">
        <div className="fila">
          <h2 id={idTitulo} className="hoja-titulo">{titulo}</h2>
          <button type="button" className="enlace" onClick={() => cerrar()}>Cerrar</button>
        </div>
        <p className="suave sin-margen">
          {uno ? 'Antes de la primera serie.' : 'Antes de empezar: movilidad para todo lo que vas a hacer hoy.'}
        </p>
      </div>
      <div className="hoja-cuerpo">
        <Calentamiento ejercicioIds={ejercicioIds}
          aproximacion={uno ? { ejercicioId: uno, kg: kg ?? null, salto: salto(historial, uno) } : undefined} />
        <button type="button" className="boton bloque" onClick={() => cerrar()}>Listo</button>
      </div>
    </dialog>
  );
}
