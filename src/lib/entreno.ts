// Registro de entrenos: series, récords, volumen y progreso.
import { EJERCICIOS_POR_ID, type Musculo, type Rutina } from '../data/ejercicios.ts';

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

export function nuevaSesion(rutina: Rutina | null, historial: Sesion[], ahora = Date.now()): Sesion {
  return {
    id: String(ahora),
    nombre: rutina?.nombre ?? 'Entreno libre',
    rutinaId: rutina?.id ?? null,
    inicio: ahora,
    ejercicios: (rutina?.ejercicios ?? []).map((r) => {
      const prev = seriesAnteriores(historial, r.id);
      return {
        id: r.id,
        series: Array.from({ length: r.series }, (_, i) => ({
          kg: prev[i]?.kg ?? prev[prev.length - 1]?.kg ?? (EJERCICIOS_POR_ID[r.id]?.corporal ? 0 : null),
          reps: prev[i]?.reps ?? r.reps,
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
