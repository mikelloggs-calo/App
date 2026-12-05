import { useEffect, useId, useRef, useState } from 'react';
import { Icono } from '../../components/comunes.tsx';
import { buscarEjercicios } from '../../lib/entreno.ts';
import { reloj } from '../../lib/estado.ts';
import './entreno.css';

/** Biblioteca de ejercicios en una hoja modal, con buscador y agrupada por músculo. */
export function SelectorEjercicio({ titulo = 'Añadir ejercicio', yaAnadidos = [], onElegir, onCerrar }: {
  titulo?: string;
  /** Ejercicios que ya están: se muestran marcados y no se pueden volver a elegir. */
  yaAnadidos?: string[];
  onElegir: (id: string) => void;
  onCerrar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busqueda, setBusqueda] = useState('');
  const idTitulo = useId();
  const idBuscar = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal?.();
    return () => d?.close?.();
  }, []);
  const grupos = buscarEjercicios(busqueda);
  const ya = new Set(yaAnadidos);

  return (
    <dialog ref={ref} className="hoja" aria-labelledby={idTitulo} onCancel={(e) => { e.preventDefault(); onCerrar(); }}>
      <div className="hoja-cabecera">
        <div className="fila">
          <h2 id={idTitulo} className="h2">{titulo}</h2>
          <button type="button" className="enlace" onClick={onCerrar}>Cerrar</button>
        </div>
        <label htmlFor={idBuscar} className="solo-lector">Buscar ejercicio</label>
        <input id={idBuscar} className="entrada" type="search" placeholder="Buscar por nombre o músculo"
          autoComplete="off" value={busqueda} onChange={(e) => setBusqueda(e.currentTarget.value)} />
      </div>
      <div className="hoja-cuerpo">
        {grupos.length === 0 && <p className="vacio">No hay ningún ejercicio que coincida con «{busqueda}».</p>}
        {grupos.map((g) => (
          <section key={g.musculo} aria-label={g.musculo}>
            <h3 className="etiqueta">{g.musculo}</h3>
            <ul className="lista lista-limpia">
              {g.ejercicios.map((x) => {
                const anadido = ya.has(x.id);
                return (
                  <li key={x.id}>
                    <button type="button" className="ejercicio-opcion" disabled={anadido} onClick={() => onElegir(x.id)}>
                      <span>
                        <b>{x.nombre}</b>
                        <small className="suave">
                          Descanso {reloj(x.descanso)}{x.corporal ? ' · peso corporal' : ''}
                        </small>
                      </span>
                      {anadido
                        ? <span className="chip">Añadido</span>
                        : <span className="redondo" aria-hidden="true"><Icono nombre="mas" tam={18} /></span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </dialog>
  );
}
