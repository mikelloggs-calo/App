// Cálculos puros de la página Progreso (sin React): resumen, escalas, etiquetas y fechas.
import { EJERCICIOS_POR_ID } from '../../data/ejercicios.ts';
import { estadisticas, inicioSemana, records, type Sesion } from '../../lib/entreno.ts';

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

/** Entrenos totales, de esta semana y volumen de esta semana frente a la anterior. */
export function resumen(historial: Sesion[], hoy = new Date()) {
  const lunes = inicioSemana(hoy).getTime();
  const lunesAnterior = lunes - 7 * DIA;
  let semana = 0;
  let volumen = 0;
  let volumenAnterior = 0;
  for (const s of historial) {
    if (s.inicio >= lunes) {
      semana++;
      volumen += estadisticas(s).volumen;
    } else if (s.inicio >= lunesAnterior) volumenAnterior += estadisticas(s).volumen;
  }
  const cambio = volumenAnterior > 0 ? (volumen - volumenAnterior) / volumenAnterior : null;
  return { total: historial.length, semana, volumen, volumenAnterior, cambio };
}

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

/** Franja horizontal [desde, hasta] (0…1) cuyo punto más cercano es el i-ésimo. */
export function franja(xs: number[], i: number): [number, number] {
  const n = xs.length;
  if (n === 1) return [0, 1];
  const izq = i > 0 ? (xs[i - 1] + xs[i]) / 2 : xs[i] - Math.min(0.06, (xs[1] - xs[0]) / 2);
  const der = i < n - 1 ? (xs[i] + xs[i + 1]) / 2 : xs[i] + Math.min(0.06, (xs[n - 1] - xs[n - 2]) / 2);
  // Si dos sesiones caen el mismo día, al menos 1 % de ancho para que se puedan enfocar.
  return der - izq < 0.01 ? [xs[i] - 0.005, xs[i] + 0.005] : [izq, der];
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
