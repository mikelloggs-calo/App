import { useId } from 'react';
import { Icono } from '../../components/comunes.tsx';
import { EJERCICIOS_POR_ID } from '../../data/ejercicios.ts';
import { MOVIMIENTOS, type Equipo } from '../../data/movimientos.ts';
import { enlaceVideos, tecnicaDe } from '../../data/tecnica.ts';
import { Demostracion } from './demostracion/Demostracion.tsx';
import { varianteDe } from './demostracion/variantes.ts';
import { useDialogoAnimado } from './movimiento.ts';
import './entreno.css';

const MATERIAL: Record<Equipo, string> = {
  barra: 'Barra',
  mancuerna: 'Mancuernas',
  maquina: 'Máquina',
  polea: 'Polea',
  corporal: 'Sin material',
};

/** Hoja con cómo se hace un ejercicio: animación, pasos, errores frecuentes y enlace a vídeos. */
export default function FichaEjercicio({ ejercicioId, onCerrar }: { ejercicioId: string; onCerrar: () => void }) {
  const { props, cerrar } = useDialogoAnimado(onCerrar);
  const idTitulo = useId();
  const info = EJERCICIOS_POR_ID[ejercicioId];
  const nombre = info?.nombre ?? ejercicioId;
  const mov = MOVIMIENTOS[ejercicioId];
  const variante = varianteDe(ejercicioId);
  const tecnica = tecnicaDe(ejercicioId);

  return (
    <dialog {...props} className="hoja-entreno ficha" aria-labelledby={idTitulo}>
      <div className="hoja-cabecera">
        <div className="fila">
          <h2 id={idTitulo} className="hoja-titulo">{nombre}</h2>
          <button type="button" className="enlace" onClick={() => cerrar()}>Cerrar</button>
        </div>
        {info && (
          <p className="suave sin-margen">
            {info.musculo}{mov ? ` · ${MATERIAL[mov.equipo]}` : ''}
          </p>
        )}
      </div>
      <div className="hoja-cuerpo">
        {variante && <Demostracion variante={variante} nombre={nombre} />}
        {tecnica ? (
          <>
            <section aria-labelledby={`${idTitulo}-pasos`}>
              <h3 id={`${idTitulo}-pasos`} className="grupo-titulo">Cómo se hace</h3>
              <ol className="ficha-pasos">
                {tecnica.pasos.map((p) => <li key={p}>{p}</li>)}
              </ol>
            </section>
            <section aria-labelledby={`${idTitulo}-errores`}>
              <h3 id={`${idTitulo}-errores`} className="grupo-titulo">Errores frecuentes</h3>
              <ul className="ficha-errores">
                {tecnica.errores.map((p) => <li key={p}>{p}</li>)}
              </ul>
            </section>
          </>
        ) : (
          <p className="vacio">Este ejercicio no tiene explicación en la app; puedes ver vídeos de cómo hacerlo.</p>
        )}
        <a className="boton secundario ficha-videos" href={enlaceVideos(nombre)} target="_blank" rel="noopener noreferrer">
          <Icono nombre="play" tam={16} /> Ver vídeos en YouTube
          <span className="solo-lector"> (se abre fuera de la app)</span>
          <Icono nombre="externo" tam={16} />
        </a>
        <p className="ficha-nota suave">
          Empieza con poco peso hasta que el movimiento te salga fácil. Si notas dolor (no el esfuerzo
          normal), para y prueba con menos peso o con otro ejercicio.
        </p>
      </div>
    </dialog>
  );
}
