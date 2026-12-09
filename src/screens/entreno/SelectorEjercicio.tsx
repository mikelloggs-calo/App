import { useDeferredValue, useId, useMemo, useState } from 'react';
import { Icono } from '../../components/comunes.tsx';
import type { Musculo } from '../../data/ejercicios.ts';
import { buscarEjercicios } from '../../lib/entreno.ts';
import { reloj } from '../../lib/estado.ts';
import { VerFicha } from './VerFicha.tsx';
import { useDialogoAnimado } from './movimiento.ts';
import './entreno.css';

/**
 * Biblioteca de ejercicios en una hoja modal que sube desde abajo, con buscador,
 * filtro por músculo y agrupada por músculo.
 */
export function SelectorEjercicio({ titulo = 'Añadir ejercicio', yaAnadidos = [], onElegir, onCerrar }: {
  titulo?: string;
  /** Ejercicios que ya están: se muestran marcados y no se pueden volver a elegir. */
  yaAnadidos?: string[];
  onElegir: (id: string) => void;
  onCerrar: () => void;
}) {
  const { props, cerrar } = useDialogoAnimado(onCerrar);
  const [busqueda, setBusqueda] = useState('');
  const [musculo, setMusculo] = useState<Musculo | null>(null);
  const [viendo, setViendo] = useState<string | null>(null);
  const idTitulo = useId();
  const idBuscar = useId();
  const texto = useDeferredValue(busqueda);
  const todos = useMemo(() => buscarEjercicios(texto), [texto]);
  const grupos = musculo ? todos.filter((g) => g.musculo === musculo) : todos;
  const musculos = useMemo(() => buscarEjercicios('').map((g) => g.musculo), []);
  const ya = new Set(yaAnadidos);

  return (
    <dialog {...props} className="hoja-entreno" aria-labelledby={idTitulo}>
      <div className="hoja-cabecera">
        <div className="fila">
          <h2 id={idTitulo} className="hoja-titulo">{titulo}</h2>
          <button type="button" className="enlace" onClick={() => cerrar()}>Cerrar</button>
        </div>
        <label htmlFor={idBuscar} className="solo-lector">Buscar ejercicio</label>
        <input id={idBuscar} className="entrada" type="search" placeholder="Buscar por nombre o músculo"
          autoComplete="off" enterKeyHint="search" value={busqueda} onChange={(e) => setBusqueda(e.currentTarget.value)} />
        <div className="chips filtro-musculo" role="group" aria-label="Filtrar por músculo">
          <button type="button" aria-pressed={musculo == null} onClick={() => setMusculo(null)}>Todos</button>
          {musculos.map((m) => (
            <button key={m} type="button" aria-pressed={musculo === m} onClick={() => setMusculo(musculo === m ? null : m)}>{m}</button>
          ))}
        </div>
      </div>
      <div className="hoja-cuerpo">
        {grupos.length === 0 && (
          <p className="vacio">
            {busqueda ? <>No hay ningún ejercicio que coincida con «{busqueda}»{musculo ? ` en ${musculo}` : ''}.</> : 'No hay ejercicios.'}
          </p>
        )}
        {grupos.map((g) => (
          <section key={g.musculo} aria-labelledby={`${idTitulo}-${g.musculo}`} className="grupo-ejercicios">
            <h3 id={`${idTitulo}-${g.musculo}`} className="grupo-titulo">{g.musculo}</h3>
            <ul className="lista-limpia">
              {g.ejercicios.map((x) => {
                const anadido = ya.has(x.id);
                return (
                  <li key={x.id} className="opcion-con-info">
                    <button type="button" className="ejercicio-opcion" disabled={anadido}
                      onClick={() => cerrar(() => onElegir(x.id))}>
                      <span className="ejercicio-opcion-texto">
                        <b>{x.nombre}</b>
                        <small>Descanso {reloj(x.descanso)}{x.corporal ? ' · sin pesas' : ''}</small>
                      </span>
                      {anadido
                        ? <span className="opcion-anadida"><Icono nombre="check" tam={16} grosor={2.5} /> Añadido</span>
                        : <span className="opcion-mas" aria-hidden="true"><Icono nombre="mas" tam={18} /></span>}
                    </button>
                    <button type="button" className="icono-boton opcion-info" aria-label={`Cómo se hace ${x.nombre}`}
                      onClick={() => setViendo(x.id)}>
                      <Icono nombre="info" tam={20} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {viendo && <VerFicha ejercicioId={viendo} onCerrar={() => setViendo(null)} />}
    </dialog>
  );
}
