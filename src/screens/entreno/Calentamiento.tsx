import { useId } from 'react';
import { escribirNumero } from '../../lib/entreno.ts';
import { estiramientosDe, tiempoCalentamiento as tiempo, seriesAproximacion } from '../../data/calentamiento.ts';
import { Demostracion } from './demostracion/Demostracion.tsx';
import { ESTIRAMIENTOS as ANIMACIONES } from './demostracion/variantes.ts';

/**
 * Calentamiento para unos ejercicios: estiramientos dinámicos (cada uno lo enseña Mancu) y, si se
 * indica `aproximacion`, las series de aproximación de ese ejercicio.
 */
export function Calentamiento({ ejercicioIds, aproximacion, nivel = 3 }: {
  ejercicioIds: string[];
  /** Nivel de los títulos (4 si va dentro de otra sección). */
  nivel?: 3 | 4;
  aproximacion?: { ejercicioId: string; kg: number | null; salto: number };
}) {
  const id = useId();
  const H = nivel === 4 ? 'h4' : 'h3';
  const lista = estiramientosDe(ejercicioIds);
  const series = aproximacion ? seriesAproximacion(aproximacion.ejercicioId, aproximacion.kg, aproximacion.salto) : [];
  return (
    <>
      {lista.length > 0 && (
        <section aria-labelledby={`${id}-estir`}>
          <H id={`${id}-estir`} className="grupo-titulo">
            Estiramientos dinámicos · {tiempo(lista.length)}
          </H>
          <ul className="lista-limpia calentamiento-lista">
            {lista.map((e) => (
              <li key={e.id} className="calentamiento-item">
                {ANIMACIONES[e.id] && <Demostracion variante={ANIMACIONES[e.id]} nombre={e.nombre} activos={e.zona} mini />}
                <div className="calentamiento-texto">
                  <b>{e.nombre}</b>
                  <span className="calentamiento-cantidad">{e.cantidad}</span>
                  {e.pasos.map((p) => <p key={p}>{p}</p>)}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {series.length > 0 && (
        <section aria-labelledby={`${id}-aprox`}>
          <H id={`${id}-aprox`} className="grupo-titulo">Series de aproximación</H>
          <div className="calentamiento-series">
            <ol className="lista-limpia">
              {series.map((x) => (
                <li key={x.pct} className="num">
                  {x.kg != null ? <b>{escribirNumero(x.kg)} kg</b> : <b>{Math.round(x.pct * 100)} % del peso</b>} × {x.reps}
                </li>
              ))}
            </ol>
            <p className="suave">
              Con poco peso, para que el cuerpo se haga al movimiento. No se apuntan; descansa un minuto entre ellas
              {aproximacion?.kg ? ` y después empieza con tus ${escribirNumero(aproximacion.kg)} kg.` : '.'}
            </p>
          </div>
        </section>
      )}
      <p className="ficha-nota suave">
        Muévete sin rebotes y sin llegar al dolor. Los estiramientos largos y quietos, mejor al terminar el entreno.
      </p>
    </>
  );
}
