import { useId } from 'react';
import { EJERCICIOS_POR_ID } from '../../data/ejercicios.ts';
import { Modal, TituloHoja, useModal } from '../../components/Hoja.tsx';
import type { Sesion } from '../../lib/entreno.ts';
import { salto } from '../../lib/sugerencias.ts';
import { Calentamiento } from './Calentamiento.tsx';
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
  const control = useModal(onCerrar);
  const { cerrar } = control;
  const idTitulo = useId();
  const uno = ejercicioIds.length === 1 ? ejercicioIds[0] : null;
  const titulo = uno ? `Calentar: ${EJERCICIOS_POR_ID[uno]?.nombre ?? uno}` : 'Calentamiento';
  return (
    <Modal control={control} className="ficha" aria-labelledby={idTitulo}>
      <div className="hoja-cabecera">
        <TituloHoja id={idTitulo} onCerrar={() => cerrar()}>{titulo}</TituloHoja>
        <p className="suave sin-margen">
          {uno ? 'Antes de la primera serie.' : 'Antes de empezar: movilidad para todo lo que vas a hacer hoy.'}
        </p>
      </div>
      <div className="hoja-cuerpo">
        <Calentamiento ejercicioIds={ejercicioIds}
          aproximacion={uno ? { ejercicioId: uno, kg: kg ?? null, salto: salto(historial, uno) } : undefined} />
        <button type="button" className="boton bloque" onClick={() => cerrar()}>Listo</button>
      </div>
    </Modal>
  );
}
