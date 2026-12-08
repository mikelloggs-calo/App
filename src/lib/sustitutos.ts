// Sustitutos de un ejercicio: otros que trabajan lo mismo, para cuando una máquina está ocupada,
// falta material o un movimiento molesta. Primero el mismo patrón de movimiento con otro
// material, luego patrones afines y, por último, el mismo músculo.
import { EJERCICIOS, EJERCICIOS_POR_ID, type Ejercicio, type Rutina } from '../data/ejercicios.ts';
import { AFINES, MOVIMIENTOS, NOMBRE_EQUIPO, NOMBRE_PATRON } from '../data/movimientos.ts';
import { seriesAnteriores, type EjercicioSesion, type Serie, type Sesion } from './entreno.ts';

export type Parecido = 'mismo-movimiento' | 'parecido' | 'mismo-musculo';

export interface Sustituto {
  ejercicio: Ejercicio;
  parecido: Parecido;
  /** Por qué se propone, en una línea («Mismo movimiento, con mancuernas»). */
  motivo: string;
  /** Ya lo has hecho alguna vez: se rellenan tus pesos. */
  conocido: boolean;
}

const PUNTOS: Record<Parecido, number> = { 'mismo-movimiento': 100, parecido: 60, 'mismo-musculo': 30 };

/** Materiales que se manejan de forma parecida (máquina y polea; barra y mancuernas). */
const CERCANOS: Record<string, string> = { maquina: 'polea', polea: 'maquina', barra: 'mancuerna', mancuerna: 'barra' };

/**
 * Ejercicios que pueden sustituir a `id`, del más parecido al menos. `excluir`: los que ya están
 * en la sesión o la rutina (no tiene sentido proponerlos). `material`: 'otro' prefiere otro
 * material (la máquina está ocupada); 'parecido', uno que se maneje igual (cambiar de ejercicio
 * para seguir progresando sin aprender una técnica nueva).
 */
export function sustitutos(
  id: string, historial: Sesion[], excluir: string[] = [], max = 8, material: 'otro' | 'parecido' = 'otro',
): Sustituto[] {
  const original = EJERCICIOS_POR_ID[id];
  if (!original) return [];
  const mov = MOVIMIENTOS[id];
  const fuera = new Set([id, ...excluir]);
  const hechos = new Set(historial.flatMap((s) => s.ejercicios.map((e) => e.id)));
  const candidatos: (Sustituto & { puntos: number })[] = [];
  for (const ej of EJERCICIOS) {
    if (fuera.has(ej.id)) continue;
    const otro = MOVIMIENTOS[ej.id];
    let parecido: Parecido | null = null;
    if (mov && otro?.patron === mov.patron) parecido = 'mismo-movimiento';
    else if (mov && otro && AFINES[mov.patron].includes(otro.patron) && ej.musculo === original.musculo) parecido = 'parecido';
    else if (ej.musculo === original.musculo) parecido = 'mismo-musculo';
    if (!parecido) continue;
    // Medir distinto (segundos frente a repeticiones) complica seguir el progreso: algo menos arriba.
    const mismaMedida = (ej.medida ?? null) === (original.medida ?? null);
    const conocido = hechos.has(ej.id);
    let puntos = PUNTOS[parecido] + (conocido ? 8 : 0) + (mismaMedida ? 0 : -15);
    if (otro && mov) {
      if (material === 'otro') {
        // Con el mismo patrón, mejor otro material (si la máquina está ocupada, otra igual tampoco sirve).
        if (parecido === 'mismo-movimiento' && otro.equipo !== mov.equipo) puntos += 6;
      } else if (otro.equipo === mov.equipo) puntos += 6;
      else if (CERCANOS[mov.equipo] === otro.equipo) puntos += 4;
      // Sin material rinde menos si vienes de mover peso.
      if (otro.equipo === 'corporal' && mov.equipo !== 'corporal') puntos -= 5;
    }
    candidatos.push({ ejercicio: ej, parecido, motivo: motivo(parecido, ej), conocido, puntos });
  }
  return candidatos
    .sort((a, b) => b.puntos - a.puntos || a.ejercicio.nombre.localeCompare(b.ejercicio.nombre, 'es'))
    .slice(0, max)
    .map(({ puntos: _, ...s }) => s);
}

function motivo(parecido: Parecido, ej: Ejercicio): string {
  const mov = MOVIMIENTOS[ej.id];
  const equipo = mov ? NOMBRE_EQUIPO[mov.equipo] : '';
  if (parecido === 'mismo-movimiento') return `Mismo movimiento, ${equipo}`;
  if (parecido === 'parecido' && mov) return `Movimiento parecido (${NOMBRE_PATRON[mov.patron]}), ${equipo}`;
  return `Trabaja ${ej.musculo.toLowerCase()}${equipo ? `, ${equipo}` : ''}`;
}

/** Series para el sustituto: mismas repeticiones objetivo y, si ya lo has hecho, tus kilos. */
function seriesSustituto(nuevoId: string, pendientes: Serie[], historial: Sesion[]): Serie[] {
  const prev = seriesAnteriores(historial, nuevoId);
  const corporal = EJERCICIOS_POR_ID[nuevoId]?.corporal;
  return pendientes.map((s, i) => ({
    kg: prev[i]?.kg ?? prev[prev.length - 1]?.kg ?? (corporal ? 0 : null),
    reps: s.reps ?? prev[i]?.reps ?? null,
    hecha: false,
  }));
}

/**
 * Cambia un ejercicio de la sesión en curso por otro. Si ya había series hechas, esas se quedan
 * con el ejercicio original (cuentan en tu historial) y solo las que faltan pasan al sustituto.
 */
export function sustituirEnSesion(sesion: Sesion, ei: number, nuevoId: string, historial: Sesion[]): Sesion {
  const ej = sesion.ejercicios[ei];
  if (!ej || ej.id === nuevoId) return sesion;
  const hechas = ej.series.filter((s) => s.hecha);
  const pendientes = ej.series.filter((s) => !s.hecha);
  const nuevo: EjercicioSesion = {
    id: nuevoId,
    series: seriesSustituto(nuevoId, pendientes.length ? pendientes : [{ kg: null, reps: null, hecha: false }], historial),
  };
  const ejercicios = [...sesion.ejercicios];
  if (hechas.length) ejercicios.splice(ei, 1, { ...ej, series: hechas }, nuevo);
  else ejercicios.splice(ei, 1, nuevo);
  return { ...sesion, ejercicios };
}

/** Cambia un ejercicio de la rutina por otro, con las mismas series y repeticiones. */
export function sustituirEnRutina(rutina: Rutina, ejercicioId: string, nuevoId: string): Rutina {
  if (rutina.ejercicios.some((x) => x.id === nuevoId)) return rutina;
  return { ...rutina, ejercicios: rutina.ejercicios.map((x) => (x.id === ejercicioId ? { ...x, id: nuevoId } : x)) };
}
