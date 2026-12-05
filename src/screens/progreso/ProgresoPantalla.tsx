import { useState } from 'react';
import { Cabecera, Icono } from '../../components/comunes.tsx';
import { progresoEjercicio, seriesPorMusculo, volumenSemanal, type Sesion } from '../../lib/entreno.ts';
import { entero } from '../../lib/estado.ts';
import type { PropsPantalla } from '../tipos.ts';
import {
  compacto, conSigno, decimal, ejerciciosPorFrecuencia, fechaCorta, fechaLarga, haceTiempo, nombreEjercicio,
  recordsPersonales, resumen,
} from './datos.ts';
import { BarrasHorizontales, GraficaColumnas, GraficaLinea, TablaDatos, TarjetaGrafica } from './graficas.tsx';

const kgTexto = (n: number) => `${decimal(n)} kg`;
const serieTexto = (kg: number, reps: number) => `${decimal(kg)} kg × ${reps}`;

export default function ProgresoPantalla({ estado, ir, volver }: PropsPantalla) {
  const historial = estado.historial;
  const hoy = new Date();
  return (
    <>
      <button type="button" className="icono-boton pg-volver" aria-label="Volver" onClick={volver}>
        <Icono nombre="atras" />
      </button>
      <Cabecera ante="Entreno" titulo="Progreso" />
      {historial.length === 0 ? (
        <section className="tarjeta">
          <h2 className="h2">Aún no hay entrenos registrados</h2>
          <p className="suave" style={{ margin: 0, lineHeight: 1.5 }}>
            Cuando termines tu primer entreno verás aquí tu 1RM estimado por ejercicio, el volumen de cada semana,
            las series por grupo muscular y tus récords personales.
          </p>
          <button type="button" className="boton" onClick={() => ir('entreno')}>
            <Icono nombre="entreno" /> Ir a Entreno
          </button>
        </section>
      ) : (
        <>
          <Resumen historial={historial} hoy={hoy} />
          <Fuerza historial={historial} hoy={hoy} />
          <Volumen historial={historial} hoy={hoy} />
          <Musculos historial={historial} hoy={hoy} />
          <Records historial={historial} hoy={hoy} />
        </>
      )}
    </>
  );
}

interface PropsSeccion {
  historial: Sesion[];
  hoy: Date;
}

function Resumen({ historial, hoy }: PropsSeccion) {
  const r = resumen(historial, hoy);
  let comparacion: string;
  if (r.cambio != null) {
    const pct = Math.round(r.cambio * 100);
    comparacion = pct === 0
      ? `Igual que la semana pasada (${entero(r.volumenAnterior)} kg)`
      : `${conSigno(pct)} % frente a la semana pasada (${entero(r.volumenAnterior)} kg)`;
  } else comparacion = 'La semana pasada no registraste volumen.';
  return (
    <section aria-label="Resumen" className="pg-resumen" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="rejilla-2">
        <div className="tarjeta pg-dato">
          <p className="suave pequeno">Entrenos totales</p>
          <p className="grande">{entero(r.total)}</p>
        </div>
        <div className="tarjeta pg-dato">
          <p className="suave pequeno">Esta semana</p>
          <p className="grande">{entero(r.semana)}</p>
        </div>
      </div>
      <div className="tarjeta pg-dato">
        <p className="suave pequeno">Volumen esta semana</p>
        <p className="grande">{entero(r.volumen)} kg</p>
        <p className="suave pequeno">{comparacion}</p>
      </div>
    </section>
  );
}

function Fuerza({ historial, hoy }: PropsSeccion) {
  const lista = ejerciciosPorFrecuencia(historial);
  const [elegido, setElegido] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  if (!lista.length) return null;
  const id = elegido && lista.some((e) => e.id === elegido) ? elegido : lista[0].id;
  const nombre = nombreEjercicio(id);
  const puntos = progresoEjercicio(historial, id);
  const i = sel != null && sel < puntos.length ? sel : puntos.length - 1;
  const p = puntos[i];
  const primero = puntos[0];
  const ultimo = puntos[puntos.length - 1];

  return (
    <>
      <p className="etiqueta">Fuerza por ejercicio</p>
      <div className="chips pg-chips" role="group" aria-label="Ejercicio">
        {lista.map((e) => (
          <button key={e.id} type="button" aria-pressed={e.id === id}
            onClick={() => { setElegido(e.id); setSel(null); }}>
            {e.nombre}
          </button>
        ))}
      </div>
      {puntos.length === 0 ? (
        <section className="tarjeta" aria-label={`1RM estimado de ${nombre}`}>
          <h2 className="h2">{nombre}</h2>
          <p className="suave" style={{ margin: 0, lineHeight: 1.5 }}>
            No hay series con peso registradas de este ejercicio, así que no se puede estimar su 1RM. Si lo haces con
            lastre, apunta los kilos extra y aparecerá aquí.
          </p>
        </section>
      ) : (
        <TarjetaGrafica
          titulo={nombre}
          subtitulo="1RM estimado (fórmula de Epley)"
          cabecera={
            <div className="pg-seleccion" aria-live="polite">
              <p className="suave pequeno fecha">{fechaLarga(p.fecha, hoy)}</p>
              <p className="grande">{kgTexto(p.rm)}</p>
              <p className="suave pequeno">Mejor serie: {serieTexto(p.kg, p.reps)}</p>
            </div>
          }
          pie={
            <p className="suave pequeno" style={{ margin: 0 }}>
              {puntos.length > 1
                ? `${conSigno(ultimo.rm - primero.rm)} kg (${conSigno(Math.round(((ultimo.rm - primero.rm) / primero.rm) * 100))} %) desde el primer registro, el ${fechaCorta(primero.fecha, hoy)}.`
                : 'Primer registro. Cuando repitas el ejercicio verás aquí la tendencia.'}
            </p>
          }
          tabla={
            <TablaDatos titulo={`1RM estimado de ${nombre} por sesión`} columnas={['Fecha', '1RM est.', 'Mejor serie']}
              numericas={[1, 2]}
              filas={[...puntos].reverse().map((x) => [fechaCorta(x.fecha, hoy), kgTexto(x.rm), serieTexto(x.kg, x.reps)])} />
          }
        >
          <GraficaLinea
            etiqueta={`1RM estimado de ${nombre}. Usa las flechas para recorrer las sesiones.`}
            sel={i}
            onSel={setSel}
            formatoGuia={decimal}
            puntos={puntos.map((x) => ({
              fecha: x.fecha,
              valor: x.rm,
              texto: fechaCorta(x.fecha, hoy),
              aria: `${fechaCorta(x.fecha, hoy)}: 1RM estimado ${kgTexto(x.rm)}, con ${serieTexto(x.kg, x.reps)}`,
            }))}
          />
        </TarjetaGrafica>
      )}
    </>
  );
}

function nombreSemana(i: number, n: number, desde: Date, hoy: Date) {
  if (i === n - 1) return 'Esta semana';
  if (i === n - 2) return 'Semana pasada';
  return `Semana del ${fechaCorta(desde.getTime(), hoy)}`;
}

function Volumen({ historial, hoy }: PropsSeccion) {
  const semanas = volumenSemanal(historial, 8, hoy);
  const [sel, setSel] = useState(semanas.length - 1);
  const n = semanas.length;
  const s = semanas[sel];
  const hayDatos = semanas.some((x) => x.volumen > 0);
  return (
    <>
      <p className="etiqueta">Volumen</p>
      {!hayDatos ? (
        <section className="tarjeta" aria-label="Volumen semanal">
          <h2 className="h2">Volumen semanal</h2>
          <p className="suave" style={{ margin: 0, lineHeight: 1.5 }}>
            En las últimas 8 semanas no hay series hechas con peso. Cuando las registres, verás aquí los kilos
            movidos (kg × repeticiones) de cada semana.
          </p>
        </section>
      ) : (
        <TarjetaGrafica
          titulo="Volumen semanal"
          subtitulo="kg × repeticiones, últimas 8 semanas"
          cabecera={
            <div className="pg-seleccion" aria-live="polite">
              <p className="suave pequeno">{nombreSemana(sel, n, s.desde, hoy)}</p>
              <p className="grande">{entero(s.volumen)} kg</p>
            </div>
          }
          tabla={
            <TablaDatos titulo="Volumen por semana" columnas={['Semana', 'Volumen']} numericas={[1]}
              filas={[...semanas].map((x, j) => [nombreSemana(j, n, x.desde, hoy), `${entero(x.volumen)} kg`]).reverse()} />
          }
        >
          <GraficaColumnas
            etiqueta="Volumen por semana. Usa las flechas para recorrer las semanas."
            sel={sel}
            onSel={setSel}
            formatoGuia={compacto}
            columnas={semanas.map((x, j) => ({
              valor: x.volumen,
              texto: fechaCorta(x.desde.getTime(), hoy),
              aria: `${nombreSemana(j, n, x.desde, hoy)}: ${entero(x.volumen)} kg`,
            }))}
          />
        </TarjetaGrafica>
      )}
    </>
  );
}

function Musculos({ historial, hoy }: PropsSeccion) {
  const filas = seriesPorMusculo(historial, hoy).filter((f) => f.series > 0);
  return (
    <>
      <p className="etiqueta">Series por músculo</p>
      {!filas.length ? (
        <section className="tarjeta" aria-label="Series por grupo muscular esta semana">
          <h2 className="h2">Esta semana</h2>
          <p className="suave" style={{ margin: 0, lineHeight: 1.5 }}>
            Aún no has hecho series esta semana. Al terminar tu próximo entreno verás aquí cuántas series ha recibido
            cada grupo muscular.
          </p>
        </section>
      ) : (
        <TarjetaGrafica
          titulo="Esta semana"
          subtitulo="Series hechas por grupo muscular"
          tabla={
            <TablaDatos titulo="Series por grupo muscular esta semana" columnas={['Músculo', 'Series']} numericas={[1]}
              filas={filas.map((f) => [f.musculo, f.series])} />
          }
        >
          <BarrasHorizontales etiqueta="Series por grupo muscular"
            filas={filas.map((f) => ({ nombre: f.musculo, valor: f.series }))} />
        </TarjetaGrafica>
      )}
    </>
  );
}

const MAX_RECORDS = 6;

function Records({ historial, hoy }: PropsSeccion) {
  const lista = recordsPersonales(historial);
  const [todos, setTodos] = useState(false);
  if (!lista.length) return null;
  const visibles = todos ? lista : lista.slice(0, MAX_RECORDS);
  return (
    <>
      <p className="etiqueta">Récords personales</p>
      <section className="tarjeta" aria-label="Récords personales" style={{ paddingTop: 6, paddingBottom: 6, gap: 0 }}>
        <ul className="lista" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {visibles.map((r) => (
            <li key={r.id} className="pg-record">
              <div style={{ minWidth: 0 }}>
                <p style={{ fontWeight: 600 }}>{r.nombre}</p>
                <p className="suave pequeno num">
                  {r.corporal
                    ? `Peso corporal × ${r.reps}`
                    : `${serieTexto(r.kg, r.reps)} · 1RM est. ${kgTexto(r.rm)}`}
                </p>
              </div>
              <p className="suave pequeno cuando">
                <time dateTime={new Date(r.fecha).toISOString()} title={fechaLarga(r.fecha, hoy)}>
                  {haceTiempo(r.fecha, hoy)}
                </time>
              </p>
            </li>
          ))}
        </ul>
        {lista.length > MAX_RECORDS && (
          <button type="button" className="enlace" style={{ alignSelf: 'flex-start' }} aria-expanded={todos}
            onClick={() => setTodos((t) => !t)}>
            {todos ? 'Ver menos' : `Ver los ${lista.length} récords`}
          </button>
        )}
      </section>
    </>
  );
}
