import { useMemo } from 'react';
import { CabeceraPagina, Icono } from '../../components/comunes.tsx';
import { EJERCICIOS_POR_ID } from '../../data/ejercicios.ts';
import { escribirNumero, nuevaSesion } from '../../lib/entreno.ts';
import { DIAS, hoyIndice } from '../../lib/estado.ts';
import {
  analizar, aplicar, MIN_SESIONES, pesosObjetivo, planProximo, visibles,
  type Sugerencia, type TipoSugerencia,
} from '../../lib/sugerencias.ts';
import { avisar } from '../../lib/avisos.ts';
import type { PropsPantalla } from '../tipos.ts';
import './entreno.css';

const ICONO: Record<TipoSugerencia, string> = {
  'subir-peso': 'sube', 'subir-reps': 'sube', 'bajar-peso': 'baja', 'ajustar-reps': 'editar',
  'estancado': 'cambiar', 'anadir-ejercicio': 'mas', 'descarga': 'luna',
};

const nombreEj = (id: string) => EJERCICIOS_POR_ID[id]?.nombre ?? id;

function cuando(enDias: number): string {
  if (enDias === 0) return 'Hoy';
  if (enDias === 1) return 'Mañana';
  return `El ${DIAS[(hoyIndice() + enDias) % 7].toLowerCase()}`;
}

/** Botón corto: el título y el detalle ya dicen qué ejercicio y en qué rutina. */
function textoBoton(s: Sugerencia): string | null {
  const a = s.accion;
  if (!a || a.tipo === 'objetivo') return null;
  return a.tipo === 'anadir' ? 'Añadir' : 'Cambiar';
}

function hecho(s: Sugerencia, rutinas: PropsPantalla['estado']['rutinas']): string {
  const a = s.accion;
  if (a?.tipo === 'anadir') return `Añadido a ${rutinas.find((r) => r.id === a.rutinaId)?.nombre ?? 'la rutina'}`;
  if (a?.tipo === 'sustituir') return `Cambiado por ${nombreEj(a.nuevoId)}`;
  return 'Rutinas actualizadas';
}

export default function PlanPantalla({ estado, actualizar, ir, volver, atras }: PropsPantalla) {
  const { rutinas, semana, historial, sugerenciasOcultas } = estado;
  const analisis = useMemo(() => analizar({ rutinas, semana, historial }), [rutinas, semana, historial]);
  const lista = useMemo(() => visibles(analisis, sugerenciasOcultas), [analisis, sugerenciasOcultas]);
  const ocultas = analisis.sugerencias.length - lista.length;
  // Cambios de peso: una lista compacta. El resto (rutinas), una tarjeta por sugerencia.
  const pesos = lista.filter((s) => s.accion?.tipo === 'objetivo');
  const otras = lista.filter((s) => s.accion?.tipo !== 'objetivo');
  const plan = useMemo(
    () => planProximo({ rutinas, semana, historial }, pesosObjetivo(lista)),
    [rutinas, semana, historial, lista],
  );
  const descartar = (s: Sugerencia) => {
    actualizar((e) => ({ sugerenciasOcultas: [...e.sugerenciasOcultas.filter((x) => x !== s.id), s.id].slice(-400) }));
    avisar('Sugerencia descartada', () => actualizar((e) => ({ sugerenciasOcultas: e.sugerenciasOcultas.filter((x) => x !== s.id) })));
  };
  const hacer = (s: Sugerencia) => {
    if (!s.accion) return;
    const accion = s.accion;
    const antes = rutinas;
    actualizar((e) => ({ rutinas: aplicar(e.rutinas, accion) }));
    avisar(hecho(s, rutinas), () => actualizar({ rutinas: antes }));
  };
  const empezar = () => {
    if (!plan) return;
    actualizar((e) => (e.sesion ? {} : {
      sesion: nuevaSesion(plan.rutina, e.historial, Date.now(), pesosObjetivo(visibles(analizar(e), e.sugerenciasOcultas))),
      descansoFin: null,
    }));
    ir('entreno');
  };

  return (
    <>
      <CabeceraPagina titulo="Plan y sugerencias" atras={atras} onAtras={volver} />

      {plan && (
        <section className="tarjeta plan-proximo" aria-labelledby="plan-titulo">
          <p className="hoy-rutina-ante">Próximo entreno · {cuando(plan.enDias)}</p>
          <h2 id="plan-titulo" className="plan-nombre">{plan.rutina.nombre}</h2>
          <ul className="lista-limpia plan-ejercicios">
            {plan.ejercicios.map((x) => {
              const info = EJERCICIOS_POR_ID[x.id];
              const unidad = info?.medida === 'tiempo' ? ' s' : '';
              return (
                <li key={x.id} className="plan-fila">
                  <span className="plan-ejercicio">{nombreEj(x.id)}</span>
                  <span className="plan-objetivo num">
                    {x.series} × {x.reps}{unidad}
                    {x.kg != null && x.kg > 0 && <> · {escribirNumero(x.kg)} kg</>}
                  </span>
                  {x.cambio !== 0 && (
                    <span className={`plan-cambio num ${x.cambio > 0 ? 'sube' : 'baja'}`}>
                      {x.cambio > 0 ? '+' : '−'}{escribirNumero(Math.abs(x.cambio))} kg
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {plan.enDias === 0 && (
            <button type="button" className="boton bloque pulsable" disabled={!!estado.sesion} onClick={empezar}>
              <Icono nombre="play" tam={18} /> {estado.sesion ? 'Ya tienes un entreno en curso' : `Empezar ${plan.rutina.nombre}`}
            </button>
          )}
          {plan.ejercicios.some((x) => x.cambio !== 0) && (
            <p className="suave plan-nota">Los pesos nuevos se rellenan solos al empezar la rutina. Puedes cambiarlos en cada serie.</p>
          )}
        </section>
      )}

      <div className="fila titulo-seccion">
        <h2 className="etiqueta">Sugerencias</h2>
        {ocultas > 0 && (
          <button type="button" className="enlace" onClick={() => {
            actualizar({ sugerenciasOcultas: [] });
          }}>
            Mostrar descartadas ({ocultas})
          </button>
        )}
      </div>

      {analisis.conDatos === 0 ? (
        <section className="tarjeta sugerencias-vacio">
          <span className="vacio-icono" aria-hidden="true"><Icono nombre="grafica" tam={26} /></span>
          <p className="sin-margen">
            Cuando hayas hecho cada ejercicio de tus rutinas al menos {MIN_SESIONES} veces, aquí te propondré cuándo subir
            peso, ajustar repeticiones, cambiar ejercicios o añadir alguno a tu semana.
          </p>
        </section>
      ) : lista.length === 0 ? (
        <section className="tarjeta sugerencias-vacio">
          <span className="vacio-icono exito" aria-hidden="true"><Icono nombre="check" tam={26} grosor={2.5} /></span>
          <p className="sin-margen">Todo en orden: sigue con tus pesos actuales. Te avisaré cuando toque un cambio.</p>
        </section>
      ) : (
        <>
        {pesos.length > 0 && (
          <section className="tarjeta pesos-propuestos" aria-labelledby="pesos-titulo">
            <div className="fila-inicio pesos-cabecera">
              <span className="sugerencia-icono sube" aria-hidden="true"><Icono nombre="sube" tam={18} grosor={2.25} /></span>
              <h3 id="pesos-titulo" className="sugerencia-titulo">Pesos para tus próximos entrenos</h3>
            </div>
            <p className="sugerencia-detalle">
              Subes cuando completas todas las series con las repeticiones objetivo dos veces seguidas. Si no salen todas
              con el peso nuevo, no pasa nada: repítelo hasta que salgan. Se rellenan solos al empezar la rutina.
            </p>
            <ul className="lista-limpia pesos-lista">
              {pesos.map((s) => {
                const a = s.accion as Extract<NonNullable<Sugerencia['accion']>, { tipo: 'objetivo' }>;
                const sube = a.kg > a.desde;
                return (
                  <li key={s.id} className="peso-fila">
                    <span className="peso-texto">
                      <b>{nombreEj(a.ejercicioId)}</b>
                      <small className="num">
                        {escribirNumero(a.desde)} → <span className={sube ? 'peso-sube' : 'peso-baja'}>{escribirNumero(a.kg)} kg</span>
                        {!sube && ' · no llegaste a las repeticiones'}
                      </small>
                    </span>
                    <button type="button" className="boton secundario pildora pulsable" onClick={() => descartar(s)}
                      aria-label={`Mantener ${escribirNumero(a.desde)} kilos en ${nombreEj(a.ejercicioId)}`}>
                      Mantener
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {otras.length > 0 && (
        <ul className="lista-limpia sugerencias">
          {otras.map((s) => {
            const boton = textoBoton(s);
            return (
              <li key={s.id} className={`tarjeta sugerencia ${s.tipo}`}>
                <span className="sugerencia-icono" aria-hidden="true"><Icono nombre={ICONO[s.tipo]} tam={18} grosor={2.5} /></span>
                <div className="sugerencia-texto">
                  <h3 className="sugerencia-titulo">{s.titulo}</h3>
                  <p className="sugerencia-detalle">{s.detalle}</p>
                  <div className="sugerencia-acciones">
                    {boton && (
                      <button type="button" className="boton tinte pildora" onClick={() => hacer(s)} aria-label={`${boton}: ${s.titulo}`}>{boton}</button>
                    )}
                    <button type="button" className="boton secundario pildora" onClick={() => descartar(s)}>
                      Ahora no
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        )}
        </>
      )}

      <p className="suave plan-pie">
        Son propuestas a partir de tu historial ({analisis.conDatos} de {analisis.total} ejercicios con datos suficientes).
        Si un ejercicio te molesta o no puedes hacerlo, cámbialo por otro que trabaje lo mismo con el botón
        <span className="icono-en-linea" aria-label="Cambiar"><Icono nombre="cambiar" tam={14} /></span>
        en la rutina o durante el entreno.
      </p>
    </>
  );
}
