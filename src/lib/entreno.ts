// Registro de entrenos: series, récords, volumen y progreso.
import { EJERCICIOS, EJERCICIOS_POR_ID, MUSCULOS, type Ejercicio, type Musculo, type Rutina } from '../data/ejercicios.ts';

export interface Serie {
  kg: number | null;
  reps: number | null;
  hecha: boolean;
  record?: boolean;
}

export interface EjercicioSesion {
  id: string;
  series: Serie[];
}

export interface Sesion {
  id: string;
  nombre: string;
  rutinaId: string | null;
  inicio: number;
  fin?: number;
  ejercicios: EjercicioSesion[];
}

/** 1RM estimado (fórmula de Epley). Con 1 repetición es el propio peso. */
export function unoRM(kg: number, reps: number): number {
  if (!kg || !reps) return 0;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

/** Series hechas de la última vez que se hizo el ejercicio (para la columna "Anterior"). */
export function seriesAnteriores(historial: Sesion[], ejercicioId: string): Serie[] {
  for (let i = historial.length - 1; i >= 0; i--) {
    const ej = historial[i].ejercicios.find((x) => x.id === ejercicioId);
    const hechas = ej?.series.filter((s) => s.hecha) ?? [];
    if (hechas.length) return hechas;
  }
  return [];
}

/** Mejor 1RM estimado histórico de un ejercicio. */
export function mejorMarca(historial: Sesion[], ejercicioId: string): number {
  let mejor = 0;
  for (const s of historial)
    for (const ej of s.ejercicios)
      if (ej.id === ejercicioId)
        for (const x of ej.series) if (x.hecha && x.kg != null && x.reps) mejor = Math.max(mejor, unoRM(x.kg, x.reps));
  return mejor;
}

/**
 * Sesión nueva de una rutina (o libre), con los kilos de la última vez. `pesos`: peso de partida
 * propuesto por ejercicio (sugerencias de subir o bajar), que sustituye al de la última vez.
 */
export function nuevaSesion(rutina: Rutina | null, historial: Sesion[], ahora = Date.now(), pesos: Record<string, number> = {}): Sesion {
  return {
    id: String(ahora),
    nombre: rutina?.nombre ?? 'Entreno libre',
    rutinaId: rutina?.id ?? null,
    inicio: ahora,
    ejercicios: (rutina?.ejercicios ?? []).map((r) => {
      const prev = seriesAnteriores(historial, r.id);
      const objetivo = pesos[r.id];
      return {
        id: r.id,
        series: Array.from({ length: r.series }, (_, i) => ({
          kg: objetivo ?? prev[i]?.kg ?? prev[prev.length - 1]?.kg ?? (EJERCICIOS_POR_ID[r.id]?.corporal ? 0 : null),
          reps: objetivo != null ? r.reps : prev[i]?.reps ?? r.reps,
          hecha: false,
        })),
      };
    }),
  };
}

/** Marca o desmarca una serie y detecta si es récord frente al historial. */
export function marcarSerie(sesion: Sesion, ei: number, si: number, historial: Sesion[]): Sesion {
  const ejercicios = sesion.ejercicios.map((ej, i) => {
    if (i !== ei) return ej;
    const series = ej.series.map((s, j) => {
      if (j !== si) return s;
      const hecha = !s.hecha;
      const marca = mejorMarca(historial, ej.id);
      const rm = unoRM(s.kg ?? 0, s.reps ?? 0);
      return { ...s, hecha, record: hecha && marca > 0 && rm > marca };
    });
    return { ...ej, series };
  });
  return { ...sesion, ejercicios };
}

export function estadisticas(sesion: Sesion) {
  let volumen = 0;
  let hechas = 0;
  let total = 0;
  let records = 0;
  for (const ej of sesion.ejercicios)
    for (const s of ej.series) {
      total++;
      if (!s.hecha) continue;
      hechas++;
      volumen += (s.kg ?? 0) * (s.reps ?? 0);
      if (s.record) records++;
    }
  return { volumen: Math.round(volumen), hechas, total, records };
}

/** Lunes 00:00 de la semana de una fecha. */
export function inicioSemana(fecha: Date): Date {
  const d = new Date(fecha);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** Volumen (kg × reps) de cada una de las últimas `n` semanas, de la más antigua a la actual. */
export function volumenSemanal(historial: Sesion[], n = 8, hoy = new Date()) {
  const lunes = inicioSemana(hoy);
  return Array.from({ length: n }, (_, i) => {
    const desde = new Date(lunes);
    desde.setDate(desde.getDate() - (n - 1 - i) * 7);
    const hasta = new Date(desde);
    hasta.setDate(hasta.getDate() + 7);
    const volumen = historial
      .filter((s) => s.inicio >= desde.getTime() && s.inicio < hasta.getTime())
      .reduce((a, s) => a + estadisticas(s).volumen, 0);
    return { desde, volumen };
  });
}

/** Mejor 1RM estimado de un ejercicio en cada sesión en que se hizo. */
export function progresoEjercicio(historial: Sesion[], ejercicioId: string) {
  const puntos: { fecha: number; rm: number; kg: number; reps: number }[] = [];
  for (const s of historial) {
    const ej = s.ejercicios.find((x) => x.id === ejercicioId);
    if (!ej) continue;
    let mejor = { rm: 0, kg: 0, reps: 0 };
    for (const x of ej.series)
      if (x.hecha && x.kg != null && x.reps) {
        const rm = unoRM(x.kg, x.reps);
        if (rm > mejor.rm) mejor = { rm, kg: x.kg, reps: x.reps };
      }
    if (mejor.rm > 0) puntos.push({ fecha: s.inicio, ...mejor });
  }
  return puntos;
}

/** Series hechas por grupo muscular en la semana actual. */
export function seriesPorMusculo(historial: Sesion[], hoy = new Date()): { musculo: Musculo; series: number }[] {
  const desde = inicioSemana(hoy).getTime();
  const cuenta = new Map<Musculo, number>();
  for (const s of historial) {
    if (s.inicio < desde) continue;
    for (const ej of s.ejercicios) {
      const m = EJERCICIOS_POR_ID[ej.id]?.musculo;
      if (!m) continue;
      cuenta.set(m, (cuenta.get(m) ?? 0) + ej.series.filter((x) => x.hecha).length);
    }
  }
  return [...cuenta.entries()].map(([musculo, series]) => ({ musculo, series })).sort((a, b) => b.series - a.series);
}

/** Récord (mejor 1RM estimado) de cada ejercicio, con la serie y la fecha. */
export function records(historial: Sesion[]) {
  const mejor = new Map<string, { id: string; rm: number; kg: number; reps: number; fecha: number }>();
  for (const s of historial)
    for (const ej of s.ejercicios)
      for (const x of ej.series)
        if (x.hecha && x.kg != null && x.reps) {
          const rm = unoRM(x.kg, x.reps);
          const prev = mejor.get(ej.id);
          if (!prev || rm > prev.rm) mejor.set(ej.id, { id: ej.id, rm, kg: x.kg, reps: x.reps, fecha: s.inicio });
        }
  return [...mejor.values()].sort((a, b) => b.fecha - a.fecha);
}

// ---------------------------------------------------------------------------
// Edición de la sesión en curso (funciones puras: devuelven una sesión nueva).

function esRecord(historial: Sesion[], ejercicioId: string, s: Serie): boolean {
  const marca = mejorMarca(historial, ejercicioId);
  return marca > 0 && unoRM(s.kg ?? 0, s.reps ?? 0) > marca;
}

function cambiarEjercicio(sesion: Sesion, ei: number, f: (ej: EjercicioSesion) => EjercicioSesion): Sesion {
  return { ...sesion, ejercicios: sesion.ejercicios.map((ej, i) => (i === ei ? f(ej) : ej)) };
}

/** Cambia los kilos o las repeticiones de una serie. Si ya estaba hecha, recalcula si es récord. */
export function editarSerie(
  sesion: Sesion, ei: number, si: number, cambio: Partial<Pick<Serie, 'kg' | 'reps'>>, historial: Sesion[],
): Sesion {
  return cambiarEjercicio(sesion, ei, (ej) => ({
    ...ej,
    series: ej.series.map((s, j) => {
      if (j !== si) return s;
      const nueva = { ...s, ...cambio };
      return s.hecha ? { ...nueva, record: esRecord(historial, ej.id, nueva) } : nueva;
    }),
  }));
}

/** Añade una serie al final copiando los kilos y repeticiones de la última. */
export function anadirSerie(sesion: Sesion, ei: number): Sesion {
  return cambiarEjercicio(sesion, ei, (ej) => {
    const ult = ej.series[ej.series.length - 1];
    const kg = ult?.kg ?? (EJERCICIOS_POR_ID[ej.id]?.corporal ? 0 : null);
    return { ...ej, series: [...ej.series, { kg, reps: ult?.reps ?? null, hecha: false }] };
  });
}

/** Quita la última serie de un ejercicio. */
export function quitarSerie(sesion: Sesion, ei: number): Sesion {
  return cambiarEjercicio(sesion, ei, (ej) => ({ ...ej, series: ej.series.slice(0, -1) }));
}

/** Añade un ejercicio a la sesión con tantas series como la última vez (o 3), con sus pesos. */
export function anadirEjercicio(sesion: Sesion, ejercicioId: string, historial: Sesion[]): Sesion {
  const prev = seriesAnteriores(historial, ejercicioId);
  const corporal = EJERCICIOS_POR_ID[ejercicioId]?.corporal;
  const series: Serie[] = prev.length
    ? prev.map((p) => ({ kg: p.kg, reps: p.reps, hecha: false }))
    : Array.from({ length: 3 }, () => ({ kg: corporal ? 0 : null, reps: null, hecha: false }));
  return { ...sesion, ejercicios: [...sesion.ejercicios, { id: ejercicioId, series }] };
}

export function quitarEjercicio(sesion: Sesion, ei: number): Sesion {
  return { ...sesion, ejercicios: sesion.ejercicios.filter((_, i) => i !== ei) };
}

/**
 * Sesión lista para guardar en el historial: solo las series hechas (y los ejercicios con alguna).
 * Devuelve null si no se ha hecho ninguna serie.
 */
export function cerrarSesion(sesion: Sesion, fin = Date.now()): Sesion | null {
  const ejercicios = sesion.ejercicios
    .map((ej) => ({ ...ej, series: ej.series.filter((s) => s.hecha) }))
    .filter((ej) => ej.series.length > 0);
  return ejercicios.length ? { ...sesion, fin, ejercicios } : null;
}

/** Lee un número escrito por el usuario ("72,5", "72.5", "8"). Vacío o inválido → null. */
export function leerNumero(texto: string): number | null {
  const t = texto.trim().replace(',', '.');
  if (!/^\d*\.?\d*$/.test(t) || t === '' || t === '.') return null;
  return Number(t);
}

/** Número para mostrar en un campo, con coma decimal. */
export function escribirNumero(n: number | null | undefined): string {
  return n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
}

/** Duración legible: "45 min", "1 h 5 min", "< 1 min". */
export function duracionTexto(ms: number): string {
  const min = Math.floor(Math.max(0, ms) / 60000);
  if (min < 1) return '< 1 min';
  const h = Math.floor(min / 60);
  return h ? `${h} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`;
}

const normalizar = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Ejercicios de la biblioteca que coinciden con la búsqueda (por nombre o músculo), agrupados por músculo. */
export function buscarEjercicios(texto: string): { musculo: Musculo; ejercicios: Ejercicio[] }[] {
  const q = normalizar(texto);
  const coincide = (x: Ejercicio) => !q || normalizar(x.nombre).includes(q) || normalizar(x.musculo).includes(q);
  return MUSCULOS.map((musculo) => ({
    musculo,
    ejercicios: EJERCICIOS.filter((x) => x.musculo === musculo && coincide(x)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  })).filter((g) => g.ejercicios.length > 0);
}

// ---------------------------------------------------------------------------
// Edición de rutinas y de la semana.

export const LIMITES = { series: [1, 10], reps: [1, 50] } as const;

/** Rutina vacía con un nombre que no se repite ("Rutina nueva", "Rutina nueva 2"…). */
export function nuevaRutina(rutinas: Rutina[], ahora = Date.now()): Rutina {
  const nombres = new Set(rutinas.map((r) => r.nombre));
  let nombre = 'Rutina nueva';
  for (let n = 2; nombres.has(nombre); n++) nombre = `Rutina nueva ${n}`;
  let id = `rutina-${ahora}`;
  while (rutinas.some((r) => r.id === id)) id += '-';
  return { id, nombre, ejercicios: [] };
}

/** Sube (delta −1) o baja (delta +1) un ejercicio dentro de la rutina. */
export function moverEjercicio(rutina: Rutina, i: number, delta: number): Rutina {
  const j = i + delta;
  if (i < 0 || j < 0 || i >= rutina.ejercicios.length || j >= rutina.ejercicios.length) return rutina;
  const ejercicios = [...rutina.ejercicios];
  [ejercicios[i], ejercicios[j]] = [ejercicios[j], ejercicios[i]];
  return { ...rutina, ejercicios };
}

/** Suma o resta series o repeticiones objetivo, dentro de unos límites razonables. */
export function ajustarObjetivo(rutina: Rutina, i: number, campo: 'series' | 'reps', delta: number): Rutina {
  const [min, max] = LIMITES[campo];
  return {
    ...rutina,
    ejercicios: rutina.ejercicios.map((x, k) =>
      k === i ? { ...x, [campo]: Math.min(max, Math.max(min, x[campo] + delta)) } : x),
  };
}

/** Borra una rutina; los días de la semana que la usaban pasan a descanso. */
export function borrarRutina(rutinas: Rutina[], semana: (string | null)[], id: string) {
  return {
    rutinas: rutinas.filter((r) => r.id !== id),
    semana: semana.map((d) => (d === id ? null : d)),
  };
}

// ---------------------------------------------------------------------------
// Descanso entre series.

/**
 * Cuánto queda de descanso: segundos (redondeados hacia arriba) y fracción restante,
 * de 1 (recién empezado) a 0 (terminado). Sin descanso en marcha, todo a 0.
 */
export function progresoDescanso(fin: number | null, total: number, ahora: number): { segundos: number; fraccion: number } {
  if (fin == null) return { segundos: 0, fraccion: 0 };
  const restante = Math.max(0, fin - ahora);
  const segundos = Math.ceil(restante / 1000);
  const base = Math.max(total, segundos, 1) * 1000;
  return { segundos, fraccion: Math.min(1, restante / base) };
}

/** Ajusta el descanso en marcha `delta` segundos (sin bajar de ahora) y su duración total (mínimo 15 s). */
export function ajustarDescanso(fin: number, total: number, delta: number, ahora: number): { descansoFin: number; descansoTotal: number } {
  return { descansoFin: Math.max(ahora, fin + delta * 1000), descansoTotal: Math.max(15, total + delta) };
}
