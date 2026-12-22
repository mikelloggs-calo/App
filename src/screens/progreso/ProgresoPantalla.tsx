import { useMemo, useState } from 'react';
import { CabeceraPagina, Icono, Segmentos } from '../../components/comunes.tsx';
import { euros } from '../../lib/compra.ts';
import type { Sesion } from '../../lib/entreno.ts';
import { entero, type Estado, type EstadoPrecios } from '../../lib/estado.ts';
import { necesidadesSemana } from '../compra/calculos.ts';
import type { Destino, PropsPantalla } from '../tipos.ts';
import {
  PERIODOS, calendarioDias, compacto, comparativaCompra, comparativaMeses, conSigno, decimal, ejerciciosPorFrecuencia,
  enRango, fechaCorta, fechaLarga, haceTiempo, horas, masMejorados, musculosEnRango, porcentaje, rangoPeriodo,
  recordsPersonales, resumenPeriodo, serieEjercicio, textoVariacion, variacion, volumenPorTramo, type DiaCalor, type Periodo,
  type Rango,
} from './datos.ts';
import {
  BarrasHorizontales, CalendarioCalor, GraficaColumnas, GraficaLineas, Leyenda, LeyendaCalor, LineaEjemplo, ParesBarras,
  TablaDatos, TarjetaGrafica,
} from './graficas.tsx';

const kgTexto = (n: number) => `${decimal(n)} kg`;
const serieTexto = (kg: number, reps: number) => `${decimal(kg)} kg × ${reps}`;
const repsTexto = (n: number) => `${entero(n)} ${n === 1 ? 'repetición' : 'repeticiones'}`;
const volumenTexto = (n: number) => (n >= 100_000 ? `${compacto(n)} kg` : `${entero(n)} kg`);
/** Para las tarjetas del resumen: sin decimales a partir de 100 000 ("364 mil kg"). */
const volumenCorto = (n: number) =>
  n >= 100_000 ? `${n.toLocaleString('es-ES', { notation: 'compact', maximumFractionDigits: 0 })} kg` : `${entero(n)} kg`;
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export default function ProgresoPantalla({ estado, precios, ir, volver, atras }: PropsPantalla) {
  const historial = estado.historial;
  const hoy = useMemo(() => new Date(), []);
  const [periodo, setPeriodo] = useState<Periodo>('3m');
  // Ejercicio elegido: se mantiene al cambiar de periodo (si sigue habiendo datos de él).
  const [ejercicio, setEjercicio] = useState<string | null>(null);
  const rangos = useMemo(() => rangoPeriodo(periodo, historial, hoy), [periodo, historial, hoy]);
  const info = PERIODOS.find((p) => p.id === periodo)!;

  return (
    <div className="pg">
      <CabeceraPagina titulo="Tu progreso" atras={atras} onAtras={volver} />
      {historial.length === 0 ? (
        <Vacio ir={ir} />
      ) : (
        <>
          <div className="pg-filtros">
            <Segmentos etiqueta="Periodo" valor={periodo} opciones={PERIODOS} onCambio={setPeriodo} />
          </div>
          {/* La clave vuelve a montar las gráficas al cambiar de periodo, para repetir su entrada. */}
          <div key={periodo} className="pg-secciones">
            <Resumen historial={historial} periodo={periodo} hoy={hoy} anterior={info.anterior} desde={rangos.actual.desde} />
            <Ejercicio historial={historial} rango={rangos.actual} hoy={hoy} durante={info.durante} elegido={ejercicio} onElegir={setEjercicio} />
            <Volumen historial={historial} rango={rangos.actual} hoy={hoy} />
            <Consistencia historial={historial} rango={rangos.actual} hoy={hoy} />
            <Musculos historial={historial} rango={rangos.actual} />
            <p className="etiqueta pg-grupo">Comparativas</p>
            <Meses historial={historial} hoy={hoy} />
            <Mejorados historial={historial} rango={rangos.actual} durante={info.durante} />
            <Records historial={historial} hoy={hoy} />
          </div>
        </>
      )}
      <p className="etiqueta pg-grupo">Compra</p>
      <Compra estado={estado} precios={precios} ir={ir} />
    </div>
  );
}

// ---------------------------------------------------------------------------

function Vacio({ ir }: { ir: (d: Destino) => void }) {
  return (
    <section className="tarjeta pg-vacio" aria-labelledby="pg-vacio-t">
      <h2 className="h2" id="pg-vacio-t">Tu panel empieza con tu primer entreno</h2>
      <p className="suave pg-sin-margen">
        Cuando termines un entreno verás aquí tus cifras del mes, la evolución de cada ejercicio, el volumen de cada
        semana, los días que entrenas y las series por grupo muscular.
      </p>
      <figure className="pg-ejemplo-marco">
        <LineaEjemplo />
        <figcaption className="suave pequeno"><span className="chip">Ejemplo</span> Así se verá tu progreso (datos inventados).</figcaption>
      </figure>
      <button type="button" className="boton" onClick={() => ir('entreno')}>
        <Icono nombre="entreno" /> Empezar un entreno
      </button>
    </section>
  );
}

// ---------------------------------------------------------------------------

function Resumen({ historial, periodo, hoy, anterior, desde }: {
  historial: Sesion[]; periodo: Periodo; hoy: Date; anterior: string; desde: number;
}) {
  const r = useMemo(() => resumenPeriodo(historial, periodo, hoy), [historial, periodo, hoy]);
  // Sin entrenos en el periodo anterior no hay comparación: «+30» no diría nada.
  const a = r.anterior && r.anterior.entrenos > 0 ? r.anterior : null;
  const tarjetas: { id: string; nombre: string; valor: string; v: ReturnType<typeof variacion>; formato?: (n: number) => string; nota?: string }[] = [
    { id: 'entrenos', nombre: 'Entrenos', valor: entero(r.actual.entrenos), v: variacion(r.actual.entrenos, a?.entrenos) },
    { id: 'volumen', nombre: 'Volumen', valor: volumenCorto(r.actual.volumen), v: variacion(r.actual.volumen, a?.volumen), formato: (n) => `${conSigno(n)} kg` },
    { id: 'series', nombre: 'Series', valor: entero(r.actual.series), v: variacion(r.actual.series, a?.series) },
    { id: 'tiempo', nombre: 'Tiempo entrenando', valor: horas(r.actual.tiempo), v: variacion(r.actual.tiempo, a?.tiempo),
      formato: (n) => `${n > 0 ? '+' : '−'}${horas(Math.abs(n))}` },
    { id: 'records', nombre: 'Récords', valor: entero(r.actual.records), v: variacion(r.actual.records, a?.records) },
    { id: 'racha', nombre: 'Racha', valor: `${r.racha.actual} ${r.racha.actual === 1 ? 'semana' : 'semanas'}`, v: null,
      nota: r.racha.mejor > r.racha.actual ? `Mejor racha: ${r.racha.mejor}` : r.racha.actual > 1 ? 'Tu mejor racha' : undefined },
  ];
  return (
    <section aria-labelledby="pg-resumen-t" className="pg-resumen">
      <h2 id="pg-resumen-t" className="solo-lector">Resumen del periodo</h2>
      <ul className="pg-cifras">
        {tarjetas.map((t) => {
          const texto = textoVariacion(t.v, t.formato);
          const dir = t.v ? Math.sign(t.v.diff) : 0;
          return (
            <li key={t.id} className="tarjeta pg-cifra">
              <p className="pg-cifra-nombre">{t.nombre}</p>
              <p className="pg-cifra-valor">{t.valor}</p>
              {texto != null ? (
                <p className="pg-delta">
                  {dir !== 0 && <Icono nombre={dir > 0 ? 'arriba' : 'abajo'} tam={14} grosor={2.4} />}
                  <span>{texto}</span>
                  <span className="solo-lector"> frente a {anterior}</span>
                </p>
              ) : t.nota ? <p className="pg-delta">{t.nota}</p> : null}
            </li>
          );
        })}
      </ul>
      <p className="suave pequeno pg-sin-margen pg-nota">
        {a ? `Variación frente a ${anterior}.` : r.anterior ? 'Cuando haya un periodo anterior con entrenos verás aquí la diferencia.' : `Desde tu primer entreno, el ${fechaCorta(desde, hoy)}.`}
        {' '}La racha cuenta semanas seguidas con algún entreno.
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------

function Ejercicio({ historial, rango, hoy, durante, elegido, onElegir }: {
  historial: Sesion[]; rango: Rango; hoy: Date; durante: string; elegido: string | null; onElegir: (id: string) => void;
}) {
  const lista = useMemo(() => ejerciciosPorFrecuencia(enRango(historial, rango)), [historial, rango]);
  const [sel, setSel] = useState<number | null>(null);
  const id = elegido && lista.some((e) => e.id === elegido) ? elegido : lista[0]?.id;
  const serie = useMemo(() => (id ? serieEjercicio(historial, id, rango) : null), [historial, id, rango]);

  if (!id || !serie) {
    return (
      <section className="tarjeta" aria-labelledby="pg-ej-t">
        <h2 className="h2" id="pg-ej-t">Progreso por ejercicio</h2>
        <p className="suave pg-sin-margen">No hay entrenos en este periodo. Elige un periodo más largo para ver tu evolución.</p>
      </section>
    );
  }
  const nombre = lista.find((e) => e.id === id)!.nombre;
  const { puntos, tipo } = serie;
  const conPeso = tipo === 'peso';
  const i = sel != null && sel < puntos.length ? sel : puntos.length - 1;
  const p = puntos[i];
  const nRecords = puntos.filter((x) => x.record).length;
  const valorMarca = (v: number) => (conPeso ? kgTexto(v) : repsTexto(v));
  const describir = (x: typeof p) =>
    `${fechaLarga(x.fecha, hoy)}: ${conPeso ? `1RM estimado ${kgTexto(x.marca)}, mejor peso ${serieTexto(x.peso, x.repsPeso)}` : repsTexto(x.marca)}${x.record ? ', récord' : ''}`;

  let resumen: string;
  if (puntos.length < 2) resumen = `Un solo registro ${durante}: ${conPeso ? `1RM estimado de ${kgTexto(p.marca)}` : repsTexto(p.marca)}.`;
  else {
    const a = puntos[0].marca;
    const b = puntos[puntos.length - 1].marca;
    const cambio = a > 0 ? ` (${porcentaje((b - a) / a)})` : '';
    resumen = `${conPeso ? '1RM estimado' : 'Máximo de repeticiones'}: de ${conPeso ? valorMarca(a) : entero(a)} a ${valorMarca(b)}${cambio} en ${puntos.length} sesiones`
      + `${nRecords ? `, con ${nRecords} ${nRecords === 1 ? 'récord' : 'récords'}` : ''}.`;
  }

  const selector = (
    <label className="pg-selector">
      <span className="suave pequeno">Ejercicio</span>
      <select value={id} onChange={(e) => { onElegir(e.target.value); setSel(null); }}>
        {lista.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
      </select>
    </label>
  );

  const series = conPeso
    ? [
      { nombre: '1RM estimado', clase: 's1' as const, valores: puntos.map((x) => x.marca), final: decimal(puntos[puntos.length - 1].marca) },
      { nombre: 'Mejor peso', clase: 's2' as const, valores: puntos.map((x) => x.peso), final: decimal(puntos[puntos.length - 1].peso) },
    ]
    : [{ nombre: 'Repeticiones', clase: 's1' as const, valores: puntos.map((x) => x.marca), final: entero(puntos[puntos.length - 1].marca) }];

  return (
    <TarjetaGrafica
      titulo="Progreso por ejercicio"
      subtitulo={conPeso ? '1RM estimado (Epley) y mejor peso de cada sesión, en kg' : 'Ejercicio sin pesas: máximo de repeticiones por sesión'}
      controles={selector}
      resumen={resumen}
      cabecera={
        <div className="pg-lectura">
          <p className="suave pequeno pg-mayus">{fechaLarga(p.fecha, hoy)}</p>
          <p className="pg-lectura-valor">
            {conPeso ? <>{kgTexto(p.marca)} <span className="suave pequeno">1RM est.</span></> : repsTexto(p.marca)}
            {p.record && <span className="chip acento pg-chip-record">Récord</span>}
          </p>
          {conPeso && (
            <p className="suave pequeno">
              Mejor peso: {serieTexto(p.peso, p.repsPeso)}
              {(p.kg !== p.peso || p.reps !== p.repsPeso) && ` · 1RM con ${serieTexto(p.kg, p.reps)}`}
            </p>
          )}
        </div>
      }
      tabla={
        <TablaDatos titulo={`${nombre}: ${conPeso ? '1RM estimado y mejor peso' : 'repeticiones'} por sesión`}
          columnas={conPeso ? ['Fecha', '1RM est.', 'Mejor peso', 'Récord'] : ['Fecha', 'Repeticiones', 'Récord']}
          numericas={conPeso ? [1, 2] : [1]}
          filas={[...puntos].reverse().map((x) => conPeso
            ? [fechaCorta(x.fecha, hoy), kgTexto(x.marca), serieTexto(x.peso, x.repsPeso), x.record ? 'Sí' : '']
            : [fechaCorta(x.fecha, hoy), entero(x.marca), x.record ? 'Sí' : ''])} />
      }
    >
      <Leyenda items={[
        ...series.map((s) => ({ nombre: s.nombre, clase: s.clase, forma: 'linea' as const })),
        ...(nRecords ? [{ nombre: 'Récord', clase: 's1', forma: 'punto' as const }] : []),
      ]} />
      <GraficaLineas
        key={id}
        series={series}
        fechas={puntos.map((x) => x.fecha)}
        records={puntos.map((x) => x.record)}
        sel={i}
        onSel={setSel}
        formatoEje={decimal}
        textoX={(k) => fechaCorta(puntos[k].fecha, hoy)}
        etiqueta={`Sesión de ${nombre}. Usa las flechas para recorrerlas.`}
        valorTexto={describir(p)}
      />
    </TarjetaGrafica>
  );
}

// ---------------------------------------------------------------------------

function Volumen({ historial, rango, hoy }: { historial: Sesion[]; rango: Rango; hoy: Date }) {
  const v = useMemo(() => volumenPorTramo(historial, rango, hoy), [historial, rango, hoy]);
  const [sel, setSel] = useState<number | null>(null);
  const n = v.tramos.length;
  const i = sel != null && sel < n ? sel : n - 1;
  const semanal = v.unidad === 'semana';
  const nombreTramo = (k: number) => {
    const t = v.tramos[k];
    if (semanal) return k === n - 1 ? 'Esta semana' : k === n - 2 ? 'Semana pasada' : `Semana del ${fechaCorta(t.desde, hoy)}`;
    const d = new Date(t.desde);
    return mayuscula(d.toLocaleDateString('es-ES', { month: 'long', ...(d.getFullYear() !== hoy.getFullYear() ? { year: 'numeric' } : {}) }));
  };
  const textoX = (k: number) => semanal
    ? fechaCorta(v.tramos[k].desde, hoy)
    : new Date(v.tramos[k].desde).toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
  const hay = v.tramos.some((t) => t.volumen > 0);
  const titulo = semanal ? 'Volumen semanal' : 'Volumen mensual';
  if (!hay) {
    return (
      <section className="tarjeta" aria-labelledby="pg-vol-t">
        <h2 className="h2" id="pg-vol-t">{titulo}</h2>
        <p className="suave pg-sin-margen">En este periodo no hay series hechas con peso. Cuando las registres verás aquí los kilos movidos (kg × repeticiones).</p>
      </section>
    );
  }
  const t = v.tramos[i];
  const mayor = v.tramos.reduce((a, b, k) => (b.volumen > v.tramos[a].volumen ? k : a), 0);
  // Una semana a medias no se compara con semanas enteras.
  const frente = v.media > 0 && !t.enCurso ? (t.volumen - v.media) / v.media : null;
  const unidad = semanal ? 'semana' : 'mes';
  return (
    <TarjetaGrafica
      titulo={titulo}
      subtitulo={`kg × repeticiones por ${unidad}; la línea es la media`}
      resumen={`Media de ${volumenTexto(v.media)} por ${unidad}${n > 1 ? ` ${semanal ? 'en las semanas cerradas' : 'en los meses cerrados'}` : ''}. `
        + `${semanal ? `La semana con más volumen fue ${mayor === n - 1 ? 'esta' : mayor === n - 2 ? 'la pasada' : `la del ${fechaCorta(v.tramos[mayor].desde, hoy)}`}`
          : `El mes con más volumen fue ${nombreTramo(mayor).toLowerCase()}`}: ${volumenTexto(v.tramos[mayor].volumen)}.`}
      cabecera={
        <div className="pg-lectura">
          <p className="suave pequeno">{nombreTramo(i)}{t.enCurso ? ' (en curso)' : ''}</p>
          <p className="pg-lectura-valor">{volumenTexto(t.volumen)}</p>
          <p className="suave pequeno">{frente == null ? (t.enCurso ? 'Se compara con la media al terminar' : ' ') : frente === 0 ? 'Igual que la media' : `${porcentaje(frente)} frente a la media`}</p>
        </div>
      }
      tabla={
        <TablaDatos titulo={`Volumen por ${unidad}`} columnas={[semanal ? 'Semana' : 'Mes', 'Volumen', 'Frente a la media']} numericas={[1, 2]}
          filas={v.tramos.map((x, k) => [nombreTramo(k), volumenTexto(x.volumen), v.media > 0 && !x.enCurso ? porcentaje((x.volumen - v.media) / v.media) : '—']).reverse()} />
      }
    >
      <Leyenda items={[
        { nombre: semanal ? 'Volumen de la semana' : 'Volumen del mes', clase: 's1', forma: 'barra' },
        { nombre: `Media: ${volumenTexto(v.media)}`, clase: 'media', forma: 'linea' },
      ]} />
      <GraficaColumnas
        valores={v.tramos.map((x) => x.volumen)}
        textos={v.tramos.map((_, k) => textoX(k))}
        media={v.media}
        sel={i}
        onSel={setSel}
        formatoEje={compacto}
        etiqueta={`${titulo}. Usa las flechas para recorrer ${semanal ? 'las semanas' : 'los meses'}.`}
        valorTexto={`${nombreTramo(i)}: ${volumenTexto(t.volumen)}${frente != null ? `, ${porcentaje(frente)} frente a la media` : ''}`}
      />
    </TarjetaGrafica>
  );
}

// ---------------------------------------------------------------------------

function Consistencia({ historial, rango, hoy }: { historial: Sesion[]; rango: Rango; hoy: Date }) {
  const semanasPeriodo = Math.round((hoy.getTime() - rango.desde) / (7 * 86_400_000)) + 1;
  const semanas = Math.max(4, Math.min(26, semanasPeriodo));
  const columnas = useMemo(() => calendarioDias(historial, semanas, hoy), [historial, semanas, hoy]);
  const dias = columnas.flat();
  const ultimo = dias.findLastIndex((d) => !d.futuro);
  const [sel, setSel] = useState(ultimo);
  const textoDia = (d: DiaCalor) => `${mayuscula(fechaLarga(d.fecha, hoy))}: ${d.entrenos
    ? `${d.entrenos} ${d.entrenos === 1 ? 'entreno' : 'entrenos'}, ${d.series} series` : 'sin entreno'}`;
  const pasados = dias.filter((d) => !d.futuro);
  const entrenados = pasados.filter((d) => d.entrenos > 0).length;
  const resumen = `Entrenaste ${entrenados} de ${pasados.length} días (${Math.round((entrenados / pasados.length) * 100)} %), `
    + `una media de ${decimal((entrenados / pasados.length) * 7)} días por semana.`;
  return (
    <TarjetaGrafica
      titulo="Consistencia"
      subtitulo={`Días entrenados en las últimas ${semanas} semanas; el color indica cuántas series hiciste`}
      resumen={resumen}
      tabla={
        <TablaDatos titulo="Días entrenados por semana" columnas={['Semana', 'Días', 'Series']} numericas={[1, 2]}
          filas={columnas.map((c) => [`Semana del ${fechaCorta(c[0].fecha, hoy)}`, c.filter((d) => d.entrenos).length,
            c.reduce((a, d) => a + d.series, 0)]).reverse()} />
      }
      pie={<p className="suave pequeno pg-sin-margen pg-lectura-dia">{dias[sel] ? textoDia(dias[sel]) : ''}</p>}
    >
      <CalendarioCalor columnas={columnas} sel={sel} onSel={setSel} textoDia={textoDia}
        textoMes={(f) => new Date(f).toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')} />
      <LeyendaCalor />
    </TarjetaGrafica>
  );
}

// ---------------------------------------------------------------------------

function Musculos({ historial, rango }: { historial: Sesion[]; rango: Rango }) {
  const filas = useMemo(() => musculosEnRango(historial, rango), [historial, rango]);
  if (!filas.length) {
    return (
      <section className="tarjeta" aria-labelledby="pg-mus-t">
        <h2 className="h2" id="pg-mus-t">Series por grupo muscular</h2>
        <p className="suave pg-sin-margen">No hay series hechas en este periodo.</p>
      </section>
    );
  }
  const total = filas.reduce((a, f) => a + f.series, 0);
  return (
    <TarjetaGrafica
      titulo="Series por grupo muscular"
      subtitulo="Series hechas en el periodo"
      resumen={`${filas[0].musculo} es el grupo con más series: ${filas[0].series} de ${total}${filas.length > 1 ? `; ${filas[filas.length - 1].musculo}, el que menos (${filas[filas.length - 1].series})` : ''}.`}
      tabla={
        <TablaDatos titulo="Series por grupo muscular" columnas={['Músculo', 'Series', '% del total']} numericas={[1, 2]}
          filas={filas.map((f) => [f.musculo, f.series, `${Math.round((f.series / total) * 100)} %`])} />
      }
    >
      <BarrasHorizontales compacta etiqueta="Series por grupo muscular"
        filas={filas.map((f) => ({ id: f.musculo, nombre: f.musculo, valor: f.series, texto: entero(f.series) }))} />
    </TarjetaGrafica>
  );
}

// ---------------------------------------------------------------------------

function Meses({ historial, hoy }: { historial: Sesion[]; hoy: Date }) {
  const c = useMemo(() => comparativaMeses(historial, hoy), [historial, hoy]);
  const fmt = (id: string, n: number) => (id === 'volumen' ? volumenTexto(n) : entero(n));
  const dias = c.diaHasta === 1 ? 'el día 1' : `del 1 al ${c.diaHasta}`;
  const actual = `${c.nombreActual}`;
  const anterior = `${c.nombreAnterior} (${dias.replace('el día ', '').replace('del ', '').replace(' al ', '–')})`;
  const e = c.metricas[0];
  const dif = e.actual - e.anterior;
  const resumen = `${mayuscula(dias)} de ${c.nombreActual.toLowerCase()} llevas ${e.actual} ${e.actual === 1 ? 'entreno' : 'entrenos'}`
    + (dif === 0 ? ', los mismos que en esos días del mes pasado.'
      : `, ${Math.abs(dif)} ${dif > 0 ? 'más' : 'menos'} que en esos días del mes pasado.`)
    + ` En todo ${c.nombreAnterior.toLowerCase()} hiciste ${e.completo}.`;
  return (
    <TarjetaGrafica
      titulo="Este mes frente al anterior"
      subtitulo={`Los mismos días de cada mes (${dias})`}
      resumen={resumen}
      tabla={
        <TablaDatos titulo="Este mes frente al anterior" columnas={['', anterior, actual, `${c.nombreAnterior} completo`]} numericas={[1, 2, 3]}
          filas={c.metricas.map((m) => [m.nombre, fmt(m.id, m.anterior), fmt(m.id, m.actual), fmt(m.id, m.completo)])} />
      }
    >
      <Leyenda items={[
        { nombre: anterior, clase: 'gris', forma: 'barra' },
        { nombre: actual, clase: 's1', forma: 'barra' },
      ]} />
      <ParesBarras nombreAnterior={anterior} nombreActual={actual}
        filas={c.metricas.map((m) => ({
          id: m.id, nombre: m.nombre, anterior: m.anterior, actual: m.actual,
          textoAnterior: fmt(m.id, m.anterior), textoActual: fmt(m.id, m.actual),
        }))} />
    </TarjetaGrafica>
  );
}

function Mejorados({ historial, rango, durante: cuando }: { historial: Sesion[]; rango: Rango; durante: string }) {
  const lista = useMemo(() => masMejorados(historial, rango), [historial, rango]);
  if (!lista.length) {
    return (
      <section className="tarjeta" aria-labelledby="pg-mej-t">
        <h2 className="h2" id="pg-mej-t">Lo que más ha mejorado</h2>
        <p className="suave pg-sin-margen">
          Aún no hay ejercicios con mejora {cuando}. Hace falta repetir un ejercicio al menos dos veces en el periodo.
        </p>
      </section>
    );
  }
  const unidad = (x: (typeof lista)[number], v: number) => (x.tipo === 'peso' ? kgTexto(v) : repsTexto(v));
  return (
    <TarjetaGrafica
      titulo="Lo que más ha mejorado"
      subtitulo={`Primera sesión frente a la última, ${cuando}`}
      resumen={`${lista[0].nombre} es lo que más ha mejorado: ${porcentaje(lista[0].cambio)}.`}
      tabla={
        <TablaDatos titulo="Ejercicios que más han mejorado" columnas={['Ejercicio', 'Antes', 'Ahora', 'Mejora']} numericas={[1, 2, 3]}
          filas={lista.map((x) => [x.nombre, unidad(x, x.desde), unidad(x, x.hasta), porcentaje(x.cambio)])} />
      }
    >
      <BarrasHorizontales etiqueta="Mejora por ejercicio"
        filas={lista.map((x) => ({
          id: x.id, nombre: x.nombre, valor: x.cambio, texto: porcentaje(x.cambio),
          nota: x.tipo === 'peso'
            ? `1RM est.: ${decimal(x.desde)} → ${kgTexto(x.hasta)}`
            : `Repeticiones: ${entero(x.desde)} → ${entero(x.hasta)}`,
        }))} />
    </TarjetaGrafica>
  );
}

// ---------------------------------------------------------------------------

const MAX_RECORDS = 5;

function Records({ historial, hoy }: { historial: Sesion[]; hoy: Date }) {
  const lista = useMemo(() => recordsPersonales(historial), [historial]);
  const [todos, setTodos] = useState(false);
  if (!lista.length) return null;
  const visibles = todos ? lista : lista.slice(0, MAX_RECORDS);
  return (
    <section className="tarjeta pg-records" aria-labelledby="pg-rec-t">
      <h2 className="h2" id="pg-rec-t">Mejores marcas</h2>
      <ul className="lista pg-lista">
        {visibles.map((r) => (
          <li key={r.id} className="pg-record">
            <div style={{ minWidth: 0 }}>
              <p className="pg-record-nombre">{r.nombre}</p>
              <p className="suave pequeno num">
                {r.corporal ? repsTexto(r.reps) : `${serieTexto(r.kg, r.reps)} · 1RM est. ${kgTexto(r.rm)}`}
              </p>
            </div>
            <p className="suave pequeno pg-cuando">
              <time dateTime={new Date(r.fecha).toISOString()} title={fechaLarga(r.fecha, hoy)}>{haceTiempo(r.fecha, hoy)}</time>
            </p>
          </li>
        ))}
      </ul>
      {lista.length > MAX_RECORDS && (
        <button type="button" className="enlace" style={{ alignSelf: 'flex-start' }} aria-expanded={todos}
          onClick={() => setTodos((t) => !t)}>
          {todos ? 'Ver menos' : `Ver las ${lista.length} marcas`}
        </button>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function Compra({ estado, precios: ep, ir }: { estado: Estado; precios: EstadoPrecios; ir: (d: Destino) => void }) {
  const { perfil, plan, cadenasActivas } = estado;
  const necesidades = useMemo(() => necesidadesSemana({ perfil, plan }), [perfil, plan]);
  const comp = useMemo(
    () => (ep.precios ? comparativaCompra(ep.precios, necesidades, cadenasActivas) : null),
    [ep.precios, necesidades, cadenasActivas],
  );

  if (ep.cargando && !ep.precios) {
    return (
      <section className="tarjeta pg-esqueleto" aria-busy="true" aria-labelledby="pg-compra-t">
        <h2 className="h2" id="pg-compra-t">Coste de la compra</h2>
        <p className="solo-lector" role="status">Cargando los precios…</p>
        <div className="esqueleto" style={{ height: 14, width: '70%' }} />
        {[0.9, 0.75, 0.6].map((w, k) => (
          <div key={k} className="pg-esqueleto-fila">
            <div className="esqueleto" style={{ height: 14, width: 90 }} />
            <div className="esqueleto" style={{ height: 12, width: `${w * 100}%` }} />
          </div>
        ))}
      </section>
    );
  }
  if (!comp) {
    return (
      <section className="tarjeta" aria-labelledby="pg-compra-t">
        <h2 className="h2" id="pg-compra-t">Coste de la compra</h2>
        <p className="suave pg-sin-margen">No se han podido cargar los precios. Vuelve a intentarlo cuando tengas conexión.</p>
      </section>
    );
  }
  const { filas, productos, comun, modo } = comp;
  if (!productos || !filas.length) {
    return (
      <section className="tarjeta" aria-labelledby="pg-compra-t">
        <h2 className="h2" id="pg-compra-t">Coste de la compra</h2>
        <p className="suave pg-sin-margen">
          {productos ? 'No hay precios de tus supermercados activos.' : 'Tu plan de comidas de esta semana no tiene productos que comprar.'}
        </p>
        <button type="button" className="boton secundario" onClick={() => ir(productos ? 'ajustes' : 'comidas')}>
          {productos ? 'Elegir supermercados' : 'Ver comidas'}
        </button>
      </section>
    );
  }
  const barata = filas.find((f) => f.masBarata);
  const cara = filas.length > 1 ? filas.reduce((a, b) => (b.total > a.total ? b : a)) : null;
  const unico = filas.length === 1;
  const cesta = modo === 'comun'
    ? (comun === productos ? `tu lista de esta semana (${productos} productos)` : `los ${comun} productos de tu lista que tienen todos`)
    : 'lo que tiene cada uno de tu lista';
  const resumen = unico
    ? `${filas[0].nombre}: ${euros(filas[0].totalLista)} por ${filas[0].encontrados} de ${productos} productos de tu lista.`
    : barata
      ? `Con ${cesta}, ${barata.nombre} es el más barato: ${euros(barata.total)}`
        + `${cara && cara.id !== barata.id ? `, ${euros(cara.total - barata.total)} menos que ${cara.nombre}` : ''}.`
      : 'Ningún supermercado tiene precio para estos productos.';
  return (
    <TarjetaGrafica
      titulo="Coste de la compra"
      subtitulo={unico ? 'Lista de esta semana' : modo === 'comun' && comun < productos
        ? `Misma cesta en todos: ${comun} de ${productos} productos`
        : `Lista de esta semana: ${productos} productos`}
      resumen={resumen}
      tabla={
        <TablaDatos titulo="Coste de la compra por supermercado"
          columnas={['Supermercado', modo === 'comun' ? 'Misma cesta' : 'Lo que tiene', 'Productos', 'Todo lo que tiene']} numericas={[1, 2, 3]}
          filas={filas.map((f) => [`${f.nombre}${f.masBarata && !unico ? ' (más barato)' : ''}`, euros(f.total),
            `${f.encontrados} de ${f.productos}`, euros(f.totalLista)])} />
      }
      pie={unico ? (
        <button type="button" className="enlace" onClick={() => ir('ajustes')}>Activa más supermercados para comparar</button>
      ) : modo === 'lista' ? (
        <p className="suave pequeno pg-sin-margen">No hay productos que tengan todos: el más barato se elige entre los que tienen más.</p>
      ) : null}
    >
      <BarrasHorizontales enfasis={!unico} etiqueta="Coste por supermercado"
        filas={filas.map((f) => ({
          id: f.id,
          destacada: f.masBarata,
          valor: f.total,
          texto: euros(f.total),
          nombre: (
            <>
              {f.nombre}
              {f.masBarata && !unico && <span className="chip acento pg-chip-barato"><Icono nombre="check" tam={14} grosor={2.6} /> Más barato</span>}
            </>
          ),
          nota: `Tiene ${f.encontrados} de ${f.productos} productos${f.encontrados && modo === 'comun' && comun < productos ? ` (${euros(f.totalLista).replace(' €', '\u00a0€')} en total)` : ''}`,
        }))} />
    </TarjetaGrafica>
  );
}
