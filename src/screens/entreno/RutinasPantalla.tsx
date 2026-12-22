import { useEffect, useRef, useState } from 'react';
import { CabeceraPagina, Icono } from '../../components/comunes.tsx';
import { EJERCICIOS_POR_ID, type Rutina } from '../../data/ejercicios.ts';
import { ajustarObjetivo, borrarRutina, LIMITES, moverEjercicio, nuevaRutina, type Sesion } from '../../lib/entreno.ts';
import { DIAS } from '../../lib/estado.ts';
import { avisar } from '../../lib/avisos.ts';
import type { PropsPantalla } from '../tipos.ts';
import { useConfirmar } from './Confirmar.tsx';
import { useFlip } from './movimiento.ts';
import { SelectorEjercicio } from './SelectorEjercicio.tsx';
import { Sustitutos } from './Sustitutos.tsx';
import { VerFicha } from './VerFicha.tsx';
import { sustituirEnRutina } from '../../lib/sustitutos.ts';
import './entreno.css';

export default function RutinasPantalla({ estado, actualizar, volver, atras }: PropsPantalla) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const [recienCreada, setRecienCreada] = useState<string | null>(null);
  const [dialogo, preguntar] = useConfirmar();

  const cambiarRutina = (id: string, f: (r: Rutina) => Rutina) =>
    actualizar((e) => ({ rutinas: e.rutinas.map((r) => (r.id === id ? f(r) : r)) }));

  const crear = () => {
    const r = nuevaRutina(estado.rutinas);
    actualizar((e) => ({ rutinas: [...e.rutinas, r] }));
    setAbierta(r.id);
    setRecienCreada(r.id);
  };

  const borrar = (r: Rutina) => {
    const dias = estado.semana.flatMap((id, i) => (id === r.id ? [DIAS[i].toLowerCase()] : []));
    preguntar({
      titulo: `¿Borrar «${r.nombre}»?`,
      texto: dias.length
        ? `La usas el ${dias.join(', el ')}: ${dias.length === 1 ? 'ese día pasará' : 'esos días pasarán'} a descanso. Tu historial no se borra.`
        : 'Tu historial de entrenos no se borra.',
      si: 'Borrar rutina', peligro: true,
      accion: () => {
        actualizar((e) => borrarRutina(e.rutinas, e.semana, r.id));
        setAbierta(null);
      },
    });
  };

  return (
    <>
      <CabeceraPagina titulo="Rutinas y semana" atras={atras} onAtras={volver} />

      <h2 className="etiqueta">Semana de entreno</h2>
      <section className="tarjeta semana" aria-label="Rutina de cada día">
        <ul className="lista lista-limpia">
          {DIAS.map((dia, i) => {
            const id = `dia-${i}`;
            const valor = estado.semana[i] ?? '';
            const existe = estado.rutinas.some((r) => r.id === valor);
            return (
              <li key={dia} className="fila dia-semana">
                <label htmlFor={id}>{dia}</label>
                <select id={id} className={existe ? undefined : 'descanso-opcion'} value={existe ? valor : ''}
                  onChange={(e) => {
                    const v = e.currentTarget.value || null;
                    actualizar((st) => ({ semana: Array.from({ length: 7 }, (_, k) => (k === i ? v : st.semana[k] ?? null)) }));
                  }}>
                  <option value="">Descanso</option>
                  {estado.rutinas.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                </select>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="fila">
        <h2 className="etiqueta">Rutinas</h2>
        <button type="button" className="boton secundario pildora pulsable nueva-rutina" onClick={crear}>
          <Icono nombre="mas" tam={18} /> Nueva rutina
        </button>
      </div>
      {estado.rutinas.length === 0 && <p className="vacio-sesion tarjeta">No tienes rutinas. Crea la primera con «Nueva rutina».</p>}
      {estado.rutinas.map((r) => (
        <EditorRutina key={r.id} rutina={r} historial={estado.historial} abierta={abierta === r.id} enfocarNombre={recienCreada === r.id}
          onAbrir={() => { setAbierta(abierta === r.id ? null : r.id); setRecienCreada(null); }}
          onCambiar={(f) => cambiarRutina(r.id, f)} onBorrar={() => borrar(r)} />
      ))}
      {dialogo}
    </>
  );
}

function EditorRutina({ rutina, historial, abierta, enfocarNombre, onAbrir, onCambiar, onBorrar }: {
  rutina: Rutina;
  historial: Sesion[];
  abierta: boolean;
  enfocarNombre: boolean;
  onAbrir: () => void;
  onCambiar: (f: (r: Rutina) => Rutina) => void;
  onBorrar: () => void;
}) {
  const [eligiendo, setEligiendo] = useState(false);
  const [cambiando, setCambiando] = useState<string | null>(null);
  const [viendo, setViendo] = useState<string | null>(null);
  const nombreRef = useRef<HTMLInputElement>(null);
  const listaRef = useRef<HTMLOListElement>(null);
  useFlip(listaRef);
  useEffect(() => {
    if (abierta && enfocarNombre) {
      nombreRef.current?.focus();
      nombreRef.current?.select();
      nombreRef.current?.scrollIntoView({ block: 'center' });
    }
  }, [abierta, enfocarNombre]);
  const idPanel = `rutina-${rutina.id}`;
  /** Mueve un ejercicio; si su botón queda desactivado (llega arriba o abajo), el foco pasa al otro. */
  const mover = (i: number, delta: number) => {
    const j = i + delta;
    onCambiar((r) => moverEjercicio(r, i, delta));
    const queda = rutina.ejercicios.length - 1;
    const boton = delta < 0 ? (j === 0 ? 'bajar' : 'subir') : (j === queda ? 'subir' : 'bajar');
    requestAnimationFrame(() => document.getElementById(`${idPanel}-${boton}-${j}`)?.focus());
  };
  const series = rutina.ejercicios.reduce((a, x) => a + x.series, 0);

  return (
    <section className="tarjeta editor-rutina" aria-label={rutina.nombre || 'Rutina sin nombre'}>
      <button type="button" className="sesion-boton" aria-expanded={abierta} aria-controls={idPanel} onClick={onAbrir}>
        <span className="sesion-texto">
          <b>{rutina.nombre || 'Sin nombre'}</b>
          <small>
            {rutina.ejercicios.length} {rutina.ejercicios.length === 1 ? 'ejercicio' : 'ejercicios'} · {series} series
          </small>
        </span>
        <span className="editar-rutina-texto">
          {abierta ? 'Cerrar' : 'Editar'}
          <span className={`chevron-giro${abierta ? ' abierto' : ''}`} aria-hidden="true"><Icono nombre="abajo" tam={20} /></span>
        </span>
      </button>

      {abierta && (
        <div id={idPanel} className="panel-rutina">
          <label className="campo">
            Nombre
            <input ref={nombreRef} type="text" value={rutina.nombre} maxLength={40} autoComplete="off"
              onChange={(e) => { const nombre = e.currentTarget.value; onCambiar((r) => ({ ...r, nombre })); }}
              onBlur={(e) => { if (!e.currentTarget.value.trim()) onCambiar((r) => ({ ...r, nombre: 'Rutina' })); }} />
          </label>

          {rutina.ejercicios.length === 0 && <p className="vacio">Esta rutina aún no tiene ejercicios.</p>}
          <ol ref={listaRef} className="lista lista-limpia ejercicios-rutina">
            {rutina.ejercicios.map((x, i) => {
              const info = EJERCICIOS_POR_ID[x.id];
              const nombre = info?.nombre ?? x.id;
              return (
                <li key={x.id} data-flip={x.id} className="ejercicio-rutina">
                  <div className="fila">
                    <div style={{ minWidth: 0 }}>
                      <button type="button" className="nombre-boton nombre-ejercicio" onClick={() => setViendo(x.id)}>
                        {nombre}<span className="solo-lector">: cómo se hace</span>
                        <span className="nombre-info" aria-hidden="true"><Icono nombre="info" tam={14} /></span>
                      </button>
                      <small>{info?.musculo}</small>
                    </div>
                    <div className="fila-inicio acciones-ejercicio">
                      <button type="button" id={`${idPanel}-subir-${i}`} className="icono-boton" aria-label={`Subir ${nombre}`}
                        disabled={i === 0} onClick={() => mover(i, -1)}>
                        <Icono nombre="arriba" tam={20} />
                      </button>
                      <button type="button" id={`${idPanel}-bajar-${i}`} className="icono-boton" aria-label={`Bajar ${nombre}`}
                        disabled={i === rutina.ejercicios.length - 1} onClick={() => mover(i, 1)}>
                        <Icono nombre="abajo" tam={20} />
                      </button>
                      <button type="button" className="icono-boton" aria-label={`Cambiar ${nombre} por otro ejercicio`}
                        onClick={() => setCambiando(x.id)}>
                        <Icono nombre="cambiar" tam={20} />
                      </button>
                      <button type="button" className="icono-boton peligro-icono" aria-label={`Quitar ${nombre}`}
                        onClick={() => {
                          onCambiar((r) => ({ ...r, ejercicios: r.ejercicios.filter((_, k) => k !== i) }));
                          avisar(`${nombre} quitado`, () => onCambiar((r) => ({ ...r, ejercicios: r.ejercicios.toSpliced(i, 0, x) })));
                        }}>
                        <Icono nombre="papelera" tam={20} />
                      </button>
                    </div>
                  </div>
                  <div className="rejilla-2">
                    <Contador etiqueta="Series" nombre={nombre} valor={x.series} limites={LIMITES.series}
                      onCambio={(d) => onCambiar((r) => ajustarObjetivo(r, i, 'series', d))} />
                    <Contador etiqueta="Repeticiones" nombre={nombre} valor={x.reps} limites={LIMITES.reps}
                      onCambio={(d) => onCambiar((r) => ajustarObjetivo(r, i, 'reps', d))} />
                  </div>
                </li>
              );
            })}
          </ol>

          <button type="button" className="boton borde bloque" onClick={() => setEligiendo(true)}>
            <Icono nombre="mas" tam={20} /> Añadir ejercicio
          </button>
          <button type="button" className="boton peligro bloque" onClick={onBorrar}>
            <Icono nombre="papelera" tam={18} /> Borrar rutina
          </button>
        </div>
      )}

      {viendo && <VerFicha ejercicioId={viendo} onCerrar={() => setViendo(null)} />}
      {cambiando && (
        <Sustitutos ejercicioId={cambiando} historial={historial} excluir={rutina.ejercicios.map((x) => x.id)}
          onCerrar={() => setCambiando(null)}
          onElegir={(nuevoId) => onCambiar((r) => sustituirEnRutina(r, cambiando, nuevoId))} />
      )}
      {eligiendo && (
        <SelectorEjercicio titulo={`Añadir a ${rutina.nombre}`} yaAnadidos={rutina.ejercicios.map((x) => x.id)}
          onCerrar={() => setEligiendo(false)}
          onElegir={(id) => {
            onCambiar((r) => ({ ...r, ejercicios: [...r.ejercicios, { id, series: 3, reps: 10 }] }));
            setEligiendo(false);
          }} />
      )}
    </section>
  );
}

function Contador({ etiqueta, nombre, valor, limites: [min, max], onCambio }: {
  etiqueta: string;
  nombre: string;
  valor: number;
  limites: readonly [number, number];
  onCambio: (delta: number) => void;
}) {
  return (
    <div className="contador" role="group" aria-label={`${etiqueta} de ${nombre}`}>
      <small>{etiqueta}</small>
      <div className="fila contador-controles">
        <button type="button" className="pulsable" aria-label={`Menos ${etiqueta.toLowerCase()}`} disabled={valor <= min} onClick={() => onCambio(-1)}>
          <Icono nombre="menos" tam={20} grosor={2.5} />
        </button>
        <output className="num" aria-live="polite">{valor}</output>
        <button type="button" className="pulsable" aria-label={`Más ${etiqueta.toLowerCase()}`} disabled={valor >= max} onClick={() => onCambio(1)}>
          <Icono nombre="mas" tam={20} grosor={2.5} />
        </button>
      </div>
    </div>
  );
}
