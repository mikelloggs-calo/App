import { useId, useMemo, useState } from 'react';
import { Icono } from '../../components/comunes.tsx';
import { EJERCICIOS_POR_ID } from '../../data/ejercicios.ts';
import type { Sesion } from '../../lib/entreno.ts';
import { sustitutos, type Parecido } from '../../lib/sustitutos.ts';
import { useDialogoAnimado } from './movimiento.ts';
import { VerFicha } from './VerFicha.tsx';
import './entreno.css';

const GRUPOS: { id: Parecido; titulo: string }[] = [
  { id: 'mismo-movimiento', titulo: 'Mismo movimiento' },
  { id: 'parecido', titulo: 'Movimiento parecido' },
  { id: 'mismo-musculo', titulo: 'Mismo músculo' },
];

/**
 * Hoja con ejercicios que trabajan lo mismo que `ejercicioId`, para cambiarlo si no puedes
 * hacerlo (máquina ocupada, falta material, molestia). `rutina`: si se indica, ofrece cambiarlo
 * también en esa rutina.
 */
export function Sustitutos({ ejercicioId, historial, excluir, rutina, onElegir, onCerrar }: {
  ejercicioId: string;
  historial: Sesion[];
  excluir: string[];
  /** Nombre de la rutina donde también se puede cambiar (casilla «también en la rutina»). */
  rutina?: string;
  onElegir: (nuevoId: string, tambienRutina: boolean) => void;
  onCerrar: () => void;
}) {
  const { props, cerrar } = useDialogoAnimado(onCerrar);
  const [tambien, setTambien] = useState(false);
  const [viendo, setViendo] = useState<string | null>(null);
  const idTitulo = useId();
  const lista = useMemo(() => sustitutos(ejercicioId, historial, excluir, 10), [ejercicioId, historial, excluir]);
  const original = EJERCICIOS_POR_ID[ejercicioId];

  return (
    <dialog {...props} className="hoja-entreno" aria-labelledby={idTitulo}>
      <div className="hoja-cabecera">
        <div className="fila">
          <h2 id={idTitulo} className="hoja-titulo">Cambiar ejercicio</h2>
          <button type="button" className="enlace" onClick={() => cerrar()}>Cerrar</button>
        </div>
        <p className="suave sin-margen sustitutos-intro">
          Alternativas a <b>{original?.nombre ?? ejercicioId}</b> que trabajan {original ? original.musculo.toLowerCase() : 'lo mismo'}.
        </p>
        {rutina && (
          <label className="fila-inicio sustitutos-rutina">
            <input type="checkbox" checked={tambien} onChange={(e) => setTambien(e.currentTarget.checked)} />
            Cambiarlo también en «{rutina}»
          </label>
        )}
      </div>
      <div className="hoja-cuerpo">
        {lista.length === 0 && <p className="vacio">No hay alternativas para este ejercicio en la biblioteca.</p>}
        {GRUPOS.map((g) => {
          const deGrupo = lista.filter((s) => s.parecido === g.id);
          if (!deGrupo.length) return null;
          return (
            <section key={g.id} aria-labelledby={`${idTitulo}-${g.id}`} className="grupo-ejercicios">
              <h3 id={`${idTitulo}-${g.id}`} className="grupo-titulo">{g.titulo}</h3>
              <ul className="lista-limpia">
                {deGrupo.map((s) => (
                  <li key={s.ejercicio.id} className="opcion-con-info">
                    <button type="button" className="ejercicio-opcion" onClick={() => cerrar(() => onElegir(s.ejercicio.id, tambien))}>
                      <span className="ejercicio-opcion-texto">
                        <b>{s.ejercicio.nombre}</b>
                        <small>{s.motivo}{s.conocido ? ' · ya lo has hecho' : ''}</small>
                      </span>
                      <span className="opcion-mas" aria-hidden="true"><Icono nombre="cambiar" tam={18} /></span>
                    </button>
                    <button type="button" className="icono-boton opcion-info" aria-label={`Cómo se hace ${s.ejercicio.nombre}`}
                      onClick={() => setViendo(s.ejercicio.id)}>
                      <Icono nombre="info" tam={20} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {viendo && <VerFicha ejercicioId={viendo} onCerrar={() => setViendo(null)} />}
    </dialog>
  );
}
