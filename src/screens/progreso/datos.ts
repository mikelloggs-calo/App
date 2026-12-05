// Cálculos puros del Panel (página Progreso), sin React: periodos, cifras, series de las gráficas,
// comparativas, escalas, etiquetas y fechas. Todo recibe `hoy` para poder probarlo.
import { EJERCICIOS_POR_ID } from '../../data/ejercicios.ts';
import { resumenPorCadena, type Precios } from '../../lib/compra.ts';
import {
  estadisticas, inicioSemana, progresoEjercicio, records, seriesPorMusculo, unoRM, volumenSemanal, type Sesion,
} from '../../lib/entreno.ts';

const DIA = 86_400_000;

/** Ejercicios con al menos una serie hecha, del más al menos frecuente (nº de sesiones). */
export function ejerciciosPorFrecuencia(historial: Sesion[]): { id: string; nombre: string; veces: number }[] {
  const veces = new Map<string, { n: number; ultima: number }>();
  for (const s of historial)
    for (const ej of s.ejercicios) {
      if (!ej.series.some((x) => x.hecha)) continue;
      const prev = veces.get(ej.id);
      veces.set(ej.id, { n: (prev?.n ?? 0) + 1, ultima: Math.max(prev?.ultima ?? 0, s.inicio) });
    }
  return [...veces.entries()]
    .map(([id, v]) => ({ id, nombre: nombreEjercicio(id), veces: v.n, ultima: v.ultima }))
    .sort((a, b) => b.veces - a.veces || b.ultima - a.ultima || a.nombre.localeCompare(b.nombre, 'es'))
    .map(({ id, nombre, veces: n }) => ({ id, nombre, veces: n }));
}

export const nombreEjercicio = (id: string) => EJERCICIOS_POR_ID[id]?.nombre ?? id;

/**
 * Récords de cada ejercicio (más recientes primero). En los de peso corporal sin lastre
 * (1RM estimado = 0) el récord es el máximo de repeticiones.
 */
export function recordsPersonales(historial: Sesion[]) {
  return records(historial).map((r) => {
    if (r.rm > 0) return { ...r, nombre: nombreEjercicio(r.id), corporal: false };
    let mejor = { reps: r.reps, fecha: r.fecha };
    for (const s of historial)
      for (const ej of s.ejercicios)
        if (ej.id === r.id)
          for (const x of ej.series)
            if (x.hecha && !x.kg && x.reps && x.reps > mejor.reps) mejor = { reps: x.reps, fecha: s.inicio };
    return { ...r, ...mejor, nombre: nombreEjercicio(r.id), corporal: true };
  }).sort((a, b) => b.fecha - a.fecha);
}

/** Paso "bonito" (1, 2, 2,5, 5 × 10ⁿ) para las guías de una gráfica. */
function pasoBonito(bruto: number): number {
  const exp = Math.floor(Math.log10(bruto));
  const base = 10 ** exp;
  const f = bruto / base;
  const m = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return m * base;
}

/**
 * Escala vertical con valores redondos que contiene todos los datos.
 * `desdeCero` para barras (que siempre nacen en 0).
 */
export function escala(valores: number[], { guias = 4, desdeCero = false } = {}) {
  let min = valores.length ? Math.min(...valores) : 0;
  let max = valores.length ? Math.max(...valores) : 0;
  if (desdeCero) min = Math.min(0, min);
  if (max - min < 1e-9) {
    const margen = Math.max(1, Math.abs(max) * 0.1);
    max += margen;
    if (!desdeCero) min = Math.max(0, min - margen);
  }
  // El paso redondo más fino que no pase de `guias + 1` líneas.
  let paso = pasoBonito((max - min) / guias);
  let lo = 0;
  let hi = 0;
  for (;;) {
    lo = desdeCero ? 0 : Math.floor(min / paso) * paso;
    hi = Math.ceil(max / paso) * paso;
    if (hi <= lo) hi = lo + paso;
    if (Math.round((hi - lo) / paso) + 1 <= guias + 1) break;
    paso = pasoBonito(paso * 1.0001);
  }
  const valoresGuia: number[] = [];
  for (let v = lo; v <= hi + paso / 1000; v += paso) valoresGuia.push(Math.round(v * 1000) / 1000);
  return {
    min: lo,
    max: hi,
    guias: valoresGuia,
    /** 0 = abajo, 1 = arriba */
    pos: (v: number) => (v - lo) / (hi - lo),
  };
}

/** Posición horizontal (0…1) de cada fecha, proporcional al tiempo; si todas coinciden, repartidas. */
export function posicionesX(fechas: number[]): number[] {
  if (fechas.length === 1) return [0.5];
  const a = fechas[0];
  const b = fechas[fechas.length - 1];
  if (b - a <= 0) return fechas.map((_, i) => i / (fechas.length - 1));
  return fechas.map((f) => (f - a) / (b - a));
}

/**
 * Índices de las etiquetas del eje X que caben sin solaparse.
 * Siempre la última (lo más reciente) y, si cabe, la primera; el resto, de derecha a izquierda.
 */
export function etiquetasVisibles(posiciones: number[], anchoPx: number, anchoEtiqueta = 48): number[] {
  const n = posiciones.length;
  if (!n) return [];
  const px = posiciones.map((p) => p * anchoPx);
  const elegidos = [n - 1];
  const cabe = (i: number) => elegidos.every((j) => Math.abs(px[i] - px[j]) >= anchoEtiqueta);
  if (n > 1 && cabe(0)) elegidos.push(0);
  for (let i = n - 2; i > 0; i--) if (cabe(i)) elegidos.push(i);
  return elegidos.sort((a, b) => a - b);
}

const mismoAno = (f: Date, hoy: Date) => f.getFullYear() === hoy.getFullYear();

/** "3 dic" (o "3 dic 2025" si es de otro año). */
export function fechaCorta(fecha: number, hoy = new Date()): string {
  const f = new Date(fecha);
  return f
    .toLocaleDateString('es-ES', { day: 'numeric', month: 'short', ...(mismoAno(f, hoy) ? {} : { year: 'numeric' }) })
    .replace('.', '');
}

/** "jueves, 3 de diciembre" (con año si no es el actual). */
export function fechaLarga(fecha: number, hoy = new Date()): string {
  const f = new Date(fecha);
  return f.toLocaleDateString('es-ES', {
    weekday: 'long', day: 'numeric', month: 'long', ...(mismoAno(f, hoy) ? {} : { year: 'numeric' }),
  });
}

/** "hoy", "ayer", "hace 3 días", "hace 2 semanas", "hace 1 mes"… por días naturales. */
export function haceTiempo(fecha: number, hoy = new Date()): string {
  const a = new Date(fecha);
  a.setHours(0, 0, 0, 0);
  const b = new Date(hoy);
  b.setHours(0, 0, 0, 0);
  const dias = Math.round((b.getTime() - a.getTime()) / DIA);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  if (dias < 7) return `hace ${dias} días`;
  if (dias < 30) {
    const s = Math.floor(dias / 7);
    return `hace ${s} ${s === 1 ? 'semana' : 'semanas'}`;
  }
  if (dias < 365) {
    const m = Math.floor(dias / 30);
    return `hace ${m} ${m === 1 ? 'mes' : 'meses'}`;
  }
  const y = Math.floor(dias / 365);
  return `hace ${y} ${y === 1 ? 'año' : 'años'}`;
}

/** Número con hasta un decimal: "102,5". */
export const decimal = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });
/** Con signo: "+12,5", "−3", "0". */
export const conSigno = (n: number) =>
  n.toLocaleString('es-ES', { maximumFractionDigits: 1, signDisplay: 'exceptZero' }).replace('-', '−');
/** Compacto para ejes: "12 mil". */
export const compacto = (n: number) => n.toLocaleString('es-ES', { notation: 'compact', maximumFractionDigits: 1 });

// ---------------------------------------------------------------------------
// Periodos y cifras del resumen.

export type Periodo = '4s' | '3m' | '1a' | 'todo';

export const PERIODOS: { id: Periodo; nombre: string; anterior: string; durante: string }[] = [
  { id: '4s', nombre: '4 semanas', anterior: 'las 4 semanas anteriores', durante: 'en las últimas 4 semanas' },
  { id: '3m', nombre: '3 meses', anterior: 'los 3 meses anteriores', durante: 'en los últimos 3 meses' },
  { id: '1a', nombre: '1 año', anterior: 'el año anterior', durante: 'en el último año' },
  { id: 'todo', nombre: 'Todo', anterior: '', durante: 'desde que empezaste' },
];

/** Medianoche del día de `fecha` (hora local) desplazada `dias` días. */
export function medianoche(fecha: Date | number, dias = 0): Date {
  const d = new Date(fecha);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + dias);
  return d;
}

export interface Rango {
  desde: number;
  /** Exclusivo: medianoche de mañana. */
  hasta: number;
}

/**
 * Ventana del periodo, que acaba hoy (incluido), y la ventana de la misma duración justo anterior
 * para comparar. "Todo" empieza el día del primer entreno y no tiene anterior.
 */
export function rangoPeriodo(periodo: Periodo, historial: Sesion[], hoy = new Date()): { actual: Rango; anterior: Rango | null } {
  const hasta = medianoche(hoy, 1).getTime();
  let desde: Date;
  if (periodo === '4s') desde = medianoche(hoy, -27);
  else if (periodo === '3m') {
    desde = medianoche(hoy, 1);
    desde.setMonth(desde.getMonth() - 3);
  } else if (periodo === '1a') {
    desde = medianoche(hoy, 1);
    desde.setFullYear(desde.getFullYear() - 1);
  } else {
    const primero = historial.length ? Math.min(...historial.map((s) => s.inicio)) : hoy.getTime();
    return { actual: { desde: medianoche(primero).getTime(), hasta }, anterior: null };
  }
  const d = desde.getTime();
  return { actual: { desde: d, hasta }, anterior: { desde: d - (hasta - d), hasta: d } };
}

export const enRango = (historial: Sesion[], r: Rango) => historial.filter((s) => s.inicio >= r.desde && s.inicio < r.hasta);

const ordenar = (historial: Sesion[]) => [...historial].sort((a, b) => a.inicio - b.inicio);

/** Mejor marca de un ejercicio en una sesión: 1RM estimado si lleva peso, repeticiones si va sin pesas. */
export function esSinPesas(id: string): boolean {
  return !!EJERCICIOS_POR_ID[id]?.corporal;
}

function marcaSesion(id: string, series: Sesion['ejercicios'][number]['series']): number {
  let mejor = 0;
  for (const x of series) {
    if (!x.hecha || !x.reps) continue;
    mejor = Math.max(mejor, esSinPesas(id) ? x.reps : unoRM(x.kg ?? 0, x.reps));
  }
  return mejor;
}

/**
 * Récords: cada vez que un ejercicio supera en una sesión su mejor marca anterior (1RM estimado, o
 * repeticiones en los ejercicios sin pesas). La primera vez que se hace no cuenta como récord.
 * Devuelve claves `${sesion.id}|${ejercicio}`.
 */
export function clavesRecord(historial: Sesion[]): Set<string> {
  const mejor = new Map<string, number>();
  const claves = new Set<string>();
  for (const s of ordenar(historial))
    for (const ej of s.ejercicios) {
      const m = marcaSesion(ej.id, ej.series);
      if (m <= 0) continue;
      const prev = mejor.get(ej.id);
      if (prev != null && m > prev + 1e-9) claves.add(`${s.id}|${ej.id}`);
      if (prev == null || m > prev) mejor.set(ej.id, m);
    }
  return claves;
}

export interface Cifras {
  entrenos: number;
  /** kg × repeticiones */
  volumen: number;
  series: number;
  /** Milisegundos entrenando (sesiones con hora de fin). */
  tiempo: number;
  records: number;
}

export function cifras(sesiones: Sesion[], recordsTodos: Set<string>): Cifras {
  const c: Cifras = { entrenos: sesiones.length, volumen: 0, series: 0, tiempo: 0, records: 0 };
  for (const s of sesiones) {
    const e = estadisticas(s);
    c.volumen += e.volumen;
    c.series += e.hechas;
    if (s.fin && s.fin > s.inicio) c.tiempo += Math.min(s.fin - s.inicio, 6 * 3_600_000);
    for (const ej of s.ejercicios) if (recordsTodos.has(`${s.id}|${ej.id}`)) c.records++;
  }
  return c;
}

/** Semanas seguidas (de lunes a domingo) con algún entreno. La semana en curso no rompe la racha. */
export function rachaSemanas(historial: Sesion[], hoy = new Date()): { actual: number; mejor: number } {
  if (!historial.length) return { actual: 0, mejor: 0 };
  const SEM = 7 * DIA;
  const lunes = inicioSemana(hoy).getTime();
  // Índice de semana relativo a la actual (0 = esta, 1 = la pasada…), redondeado por el cambio de hora.
  const semanas = new Set(historial.map((s) => Math.round((lunes - inicioSemana(new Date(s.inicio)).getTime()) / SEM)));
  let actual = 0;
  for (let i = semanas.has(0) ? 0 : 1; semanas.has(i); i++) actual++;
  const orden = [...semanas].sort((a, b) => a - b);
  let mejor = 0;
  let run = 0;
  for (let k = 0; k < orden.length; k++) {
    run = k && orden[k] === orden[k - 1] + 1 ? run + 1 : 1;
    mejor = Math.max(mejor, run);
  }
  return { actual, mejor };
}

/** Variación frente al periodo anterior: null si no hay con qué comparar. */
export function variacion(actual: number, anterior: number | null | undefined): { pct: number | null; diff: number } | null {
  if (anterior == null) return null;
  return { diff: actual - anterior, pct: anterior > 0 ? (actual - anterior) / anterior : null };
}

export interface ResumenPeriodo {
  actual: Cifras;
  anterior: Cifras | null;
  racha: { actual: number; mejor: number };
}

export function resumenPeriodo(historial: Sesion[], periodo: Periodo, hoy = new Date()): ResumenPeriodo {
  const { actual, anterior } = rangoPeriodo(periodo, historial, hoy);
  const recs = clavesRecord(historial);
  return {
    actual: cifras(enRango(historial, actual), recs),
    anterior: anterior ? cifras(enRango(historial, anterior), recs) : null,
    racha: rachaSemanas(historial, hoy),
  };
}

// ---------------------------------------------------------------------------
// Progreso por ejercicio.

export interface PuntoEjercicio {
  fecha: number;
  /** Peso: 1RM estimado. Sin pesas: máximo de repeticiones. */
  marca: number;
  /** Mejor peso levantado ese día (solo con peso) y sus repeticiones. */
  peso: number;
  repsPeso: number;
  /** Serie que da el 1RM estimado (solo con peso). */
  kg: number;
  reps: number;
  record: boolean;
}

export interface SerieEjercicio {
  tipo: 'peso' | 'reps';
  puntos: PuntoEjercicio[];
}

/** Evolución de un ejercicio dentro del rango (los récords se miden contra todo el historial anterior). */
export function serieEjercicio(historial: Sesion[], id: string, rango?: Rango): SerieEjercicio {
  const ordenado = ordenar(historial);
  const recs = clavesRecord(ordenado);
  const dentro = (f: number) => !rango || (f >= rango.desde && f < rango.hasta);
  if (esSinPesas(id)) {
    const puntos: PuntoEjercicio[] = [];
    for (const s of ordenado) {
      if (!dentro(s.inicio)) continue;
      const ej = s.ejercicios.find((x) => x.id === id);
      const reps = ej ? marcaSesion(id, ej.series) : 0;
      if (reps > 0) puntos.push({ fecha: s.inicio, marca: reps, peso: 0, repsPeso: 0, kg: 0, reps, record: recs.has(`${s.id}|${id}`) });
    }
    return { tipo: 'reps', puntos };
  }
  const porFecha = new Map(ordenado.map((s) => [s.inicio, s]));
  const puntos = progresoEjercicio(ordenado, id)
    .filter((p) => dentro(p.fecha))
    .map((p) => {
      const s = porFecha.get(p.fecha)!;
      let peso = 0;
      let repsPeso = 0;
      for (const x of s.ejercicios.find((e) => e.id === id)?.series ?? [])
        if (x.hecha && x.reps && (x.kg ?? 0) > 0 && ((x.kg ?? 0) > peso || ((x.kg ?? 0) === peso && x.reps > repsPeso))) {
          peso = x.kg ?? 0;
          repsPeso = x.reps;
        }
      return { fecha: p.fecha, marca: p.rm, peso, repsPeso, kg: p.kg, reps: p.reps, record: recs.has(`${s.id}|${id}`) };
    });
  return { tipo: 'peso', puntos };
}

/** Ejercicios que más han mejorado en el rango: primera marca frente a la última, en %. */
export function masMejorados(historial: Sesion[], rango: Rango, n = 5) {
  return ejerciciosPorFrecuencia(enRango(historial, rango))
    .map(({ id, nombre }) => {
      const { tipo, puntos } = serieEjercicio(historial, id, rango);
      if (puntos.length < 2) return null;
      const desde = puntos[0].marca;
      const hasta = puntos[puntos.length - 1].marca;
      return { id, nombre, tipo, desde, hasta, cambio: (hasta - desde) / desde };
    })
    .filter((x): x is NonNullable<typeof x> => !!x && x.cambio > 0.0005)
    .sort((a, b) => b.cambio - a.cambio || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, n);
}

// ---------------------------------------------------------------------------
// Volumen, consistencia y músculos.

export interface Tramo {
  desde: number;
  volumen: number;
  /** El tramo de hoy, aún sin acabar. */
  enCurso: boolean;
}

/**
 * Volumen por semana del rango (hasta 26 semanas); si es más largo, por mes.
 * La media es la de los tramos ya cerrados (sin el que está en curso) si los hay.
 */
export function volumenPorTramo(historial: Sesion[], rango: Rango, hoy = new Date()) {
  const semanas = Math.round((inicioSemana(hoy).getTime() - inicioSemana(new Date(rango.desde)).getTime()) / (7 * DIA)) + 1;
  let unidad: 'semana' | 'mes';
  let tramos: Tramo[];
  if (semanas <= 26) {
    unidad = 'semana';
    tramos = volumenSemanal(historial, Math.max(1, semanas), hoy).map((t, i, a) => ({
      desde: t.desde.getTime(), volumen: t.volumen, enCurso: i === a.length - 1,
    }));
  } else {
    unidad = 'mes';
    const inicio = new Date(rango.desde);
    const meses = (hoy.getFullYear() - inicio.getFullYear()) * 12 + hoy.getMonth() - inicio.getMonth() + 1;
    tramos = Array.from({ length: meses }, (_, i) => {
      const a = new Date(inicio.getFullYear(), inicio.getMonth() + i, 1);
      const b = new Date(inicio.getFullYear(), inicio.getMonth() + i + 1, 1);
      const volumen = enRango(historial, { desde: a.getTime(), hasta: b.getTime() }).reduce((s, x) => s + estadisticas(x).volumen, 0);
      return { desde: a.getTime(), volumen, enCurso: i === meses - 1 };
    });
  }
  const cerrados = tramos.length > 1 ? tramos.filter((t) => !t.enCurso) : tramos;
  const media = cerrados.reduce((s, t) => s + t.volumen, 0) / cerrados.length;
  return { unidad, tramos, media };
}

export interface DiaCalor {
  fecha: number;
  entrenos: number;
  series: number;
  /** 0 = sin entreno; 1…4 según las series respecto al día con más. */
  nivel: 0 | 1 | 2 | 3 | 4;
  futuro: boolean;
}

/** Calendario de las últimas `semanas` semanas (columnas de lunes a domingo), hasta la actual. */
export function calendarioDias(historial: Sesion[], semanas: number, hoy = new Date()): DiaCalor[][] {
  const lunes = inicioSemana(hoy);
  const fin = medianoche(hoy, 1).getTime();
  const porDia = new Map<number, { entrenos: number; series: number }>();
  for (const s of historial) {
    const k = medianoche(s.inicio).getTime();
    const v = porDia.get(k) ?? { entrenos: 0, series: 0 };
    v.entrenos++;
    v.series += estadisticas(s).hechas;
    porDia.set(k, v);
  }
  const cols = Array.from({ length: semanas }, (_, c) =>
    Array.from({ length: 7 }, (_, d) => {
      const fecha = medianoche(lunes, (c - semanas + 1) * 7 + d).getTime();
      const v = porDia.get(fecha) ?? { entrenos: 0, series: 0 };
      return { fecha, ...v, nivel: 0 as DiaCalor['nivel'], futuro: fecha >= fin };
    }));
  const max = Math.max(1, ...cols.flat().map((d) => d.series));
  for (const d of cols.flat())
    if (d.entrenos) d.nivel = Math.min(4, Math.max(1, Math.ceil((d.series / max) * 4))) as DiaCalor['nivel'];
  return cols;
}

/** Series hechas por grupo muscular en el rango, de más a menos. */
export function musculosEnRango(historial: Sesion[], rango: Rango) {
  return seriesPorMusculo(enRango(historial, rango), new Date(rango.desde)).filter((m) => m.series > 0);
}

// ---------------------------------------------------------------------------
// Comparativas.

const nombreMes = (d: Date) => d.toLocaleDateString('es-ES', { month: 'long' });
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * Este mes (hasta hoy) frente a los mismos días del mes anterior, para comparar lo mismo con lo mismo.
 * También devuelve el mes anterior completo (para la tabla).
 */
export function comparativaMeses(historial: Sesion[], hoy = new Date()) {
  const este = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  const pasado = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  const finPasado = new Date(Math.min(new Date(pasado.getFullYear(), pasado.getMonth(), hoy.getDate() + 1).getTime(), este.getTime()));
  const recs = clavesRecord(historial);
  const actual = cifras(enRango(historial, { desde: este.getTime(), hasta: medianoche(hoy, 1).getTime() }), recs);
  const anterior = cifras(enRango(historial, { desde: pasado.getTime(), hasta: finPasado.getTime() }), recs);
  const completo = cifras(enRango(historial, { desde: pasado.getTime(), hasta: este.getTime() }), recs);
  return {
    nombreActual: mayuscula(nombreMes(este)),
    nombreAnterior: mayuscula(nombreMes(pasado)),
    /** Último día del mes anterior que entra en la comparación. */
    diaHasta: medianoche(finPasado, -1).getDate(),
    metricas: (['entrenos', 'volumen', 'series'] as const).map((id) => ({
      id, nombre: { entrenos: 'Entrenos', volumen: 'Volumen', series: 'Series' }[id],
      actual: actual[id], anterior: anterior[id], completo: completo[id],
    })),
  };
}

export interface FilaCompra {
  id: string;
  nombre: string;
  /** Coste de la cesta comparada (la común a todos, o la lista entera si no hay común). */
  total: number;
  /** Coste de todo lo que tiene de la lista. */
  totalLista: number;
  /** Productos de la lista que tiene / productos de la lista. */
  encontrados: number;
  productos: number;
  masBarata: boolean;
}

export interface ComparativaCompra {
  filas: FilaCompra[];
  /** Productos de la cesta comparada: los que tienen todos los supermercados activos. */
  comun: number;
  productos: number;
  /** 'comun': se compara la misma cesta en todos; 'lista': no hay productos en común y se compara lo que tiene cada uno. */
  modo: 'comun' | 'lista';
}

/**
 * Coste de la lista de la semana en cada supermercado activo, del más barato al más caro.
 * Para no comparar cestas distintas, se compara la cesta de productos que tienen todos
 * (si no hay ninguno en común, la lista entera y el más barato entre los más completos).
 */
export function comparativaCompra(precios: Precios, necesidades: Record<string, number>, activas?: string[]): ComparativaCompra {
  const cadenas = precios.cadenas.filter((c) => !activas || activas.includes(c.id));
  const p: Precios = { ...precios, cadenas };
  const ids = Object.keys(necesidades).filter((id) => necesidades[id] > 0);
  const comunes = ids.filter((id) => cadenas.length > 0 && cadenas.every((c) => precios.ingredientes[id]?.[c.id]?.length));
  const lista = resumenPorCadena(p, necesidades);
  const modo = comunes.length ? 'comun' : 'lista';
  const comparada = modo === 'comun'
    ? resumenPorCadena(p, Object.fromEntries(comunes.map((id) => [id, necesidades[id]])))
    : lista;
  const maxEncontrados = Math.max(0, ...lista.map((r) => r.encontrados));
  const candidatas = comparada.filter((r, i) => (modo === 'comun' ? true : lista[i].encontrados === maxEncontrados && maxEncontrados > 0));
  const barata = candidatas.length ? candidatas.reduce((a, b) => (b.total < a.total ? b : a)) : null;
  const filas = comparada.map((r, i) => ({
    id: r.id,
    nombre: r.nombre,
    total: r.total,
    totalLista: lista[i].total,
    encontrados: lista[i].encontrados,
    productos: ids.length,
    masBarata: r.id === barata?.id,
  }));
  filas.sort((a, b) => Number(b.masBarata) - Number(a.masBarata) || a.total - b.total || a.nombre.localeCompare(b.nombre, 'es'));
  return { filas, comun: comunes.length, productos: ids.length, modo };
}

// ---------------------------------------------------------------------------
// Formatos.

/** Porcentaje con signo y sin decimales: "+12 %", "−3 %". */
export const porcentaje = (p: number) => `${conSigno(Math.round(p * 100))} %`;

/** "12 h 5 min", "45 min", "0 min" */
export function horas(ms: number): string {
  const min = Math.round(ms / 60000);
  const h = Math.floor(min / 60);
  if (!h) return `${min} min`;
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}

/** Texto de la variación para una tarjeta del resumen. */
export function textoVariacion(v: ReturnType<typeof variacion>, formato: (n: number) => string = (n) => conSigno(n)): string | null {
  if (!v) return null;
  if (v.diff === 0) return 'Igual';
  if (v.pct == null) return formato(v.diff);
  return porcentaje(v.pct);
}
