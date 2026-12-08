// Sugerencias de entrenamiento a partir de tu historial: cuándo subir peso, cuándo ajustar las
// repeticiones, qué ejercicio cambiar si llevas tiempo sin avanzar y qué músculo se queda corto
// en tu semana. Son propuestas: nada cambia en tus rutinas hasta que pulsas «Aplicar».
//
// Progresión «doble»: con el mismo peso, cuando haces todas las series con las repeticiones
// objetivo dos sesiones seguidas, toca subir peso y volver a las repeticiones objetivo.
import { EJERCICIOS, EJERCICIOS_POR_ID, type Musculo, type Rutina } from '../data/ejercicios.ts';
import { MOVIMIENTOS, NOMBRE_EQUIPO } from '../data/movimientos.ts';
import { inicioSemana, LIMITES, unoRM, type Serie, type Sesion } from './entreno.ts';
import { sustitutos } from './sustitutos.ts';

export type TipoSugerencia =
  | 'subir-peso' | 'subir-reps' | 'bajar-peso' | 'ajustar-reps' | 'estancado' | 'anadir-ejercicio' | 'descarga';

export type Accion =
  /** Peso de partida para la próxima vez (se aplica solo al empezar la rutina; no cambia la rutina). */
  | { tipo: 'objetivo'; ejercicioId: string; kg: number; desde: number }
  /** Cambia las repeticiones objetivo del ejercicio en las rutinas que lo tienen. */
  | { tipo: 'reps'; ejercicioId: string; reps: number }
  /** Cambia el ejercicio por otro en las rutinas que lo tienen. */
  | { tipo: 'sustituir'; ejercicioId: string; nuevoId: string }
  /** Añade un ejercicio a una rutina. */
  | { tipo: 'anadir'; rutinaId: string; ejercicioId: string; series: number; reps: number };

export interface Sugerencia {
  /** Estable mientras no cambien los datos que la motivan (sirve para «Ahora no»). */
  id: string;
  tipo: TipoSugerencia;
  titulo: string;
  detalle: string;
  ejercicioId?: string;
  accion: Accion | null;
}

export interface Analisis {
  sugerencias: Sugerencia[];
  /** Ejercicios de tus rutinas con datos suficientes / total. */
  conDatos: number;
  total: number;
}

/** Sesiones con un ejercicio necesarias para proponer cambios de peso o repeticiones. */
export const MIN_SESIONES = 2;
/** Entrenos registrados necesarios para opinar sobre el volumen de la semana. */
export const MIN_ENTRENOS_VOLUMEN = 4;
/** Más de esto sin hacer un ejercicio y sus datos ya no valen para decidir el peso. */
const VIGENCIA_MS = 42 * 24 * 3600 * 1000;

/** Series semanales mínimas por músculo (orientativas) antes de proponer añadir un ejercicio. */
const MINIMO_SEMANAL: Partial<Record<Musculo, number>> = {
  Pecho: 6, Espalda: 6, Cuádriceps: 6, Femoral: 6, Glúteo: 6, Hombro: 6,
  Bíceps: 4, Tríceps: 4, Gemelo: 4, Core: 4,
};
const SUPERIOR: Musculo[] = ['Pecho', 'Espalda', 'Hombro', 'Bíceps', 'Tríceps'];
const INFERIOR: Musculo[] = ['Cuádriceps', 'Femoral', 'Glúteo', 'Aductores', 'Gemelo'];

const kgTexto = (n: number) => `${String(Math.round(n * 100) / 100).replace('.', ',')} kg`;
const nombre = (id: string) => EJERCICIOS_POR_ID[id]?.nombre ?? id;

interface Vez {
  sesionId: string;
  fecha: number;
  series: Serie[];
  /** Peso más alto de la sesión. */
  top: number;
  rm: number;
}

/** Cada vez que hiciste el ejercicio (series hechas con repeticiones), de la más antigua a la última. */
export function vecesEjercicio(historial: Sesion[], id: string): Vez[] {
  const veces: Vez[] = [];
  for (const s of [...historial].sort((a, b) => a.inicio - b.inicio)) {
    const series = s.ejercicios.filter((e) => e.id === id).flatMap((e) => e.series.filter((x) => x.hecha && x.reps));
    if (!series.length) continue;
    const top = Math.max(...series.map((x) => x.kg ?? 0));
    const rm = Math.max(...series.map((x) => unoRM(x.kg ?? 0, x.reps ?? 0)));
    veces.push({ sesionId: s.id, fecha: s.inicio, series, top, rm });
  }
  return veces;
}

/**
 * Cuánto subir de peso: el salto más pequeño que ya has usado en ese ejercicio (así encaja con
 * las placas de tu máquina) o, si no hay, uno típico según el material.
 */
export function salto(historial: Sesion[], id: string): number {
  const pesos = [...new Set(vecesEjercicio(historial, id).flatMap((v) => v.series.map((x) => x.kg ?? 0)))]
    .filter((k) => k > 0).sort((a, b) => a - b);
  let menor = Infinity;
  for (let i = 1; i < pesos.length; i++) menor = Math.min(menor, pesos[i] - pesos[i - 1]);
  if (Number.isFinite(menor) && menor >= 1) return Math.min(10, Math.round(menor * 2) / 2);
  const mov = MOVIMIENTOS[id];
  if (mov?.equipo === 'mancuerna') return 2;
  if (mov?.aislamiento) return 2.5;
  return mov?.equipo === 'barra' && !mov.aislamiento ? 5 : 2.5;
}

/** Todas las series objetivo hechas con el peso más alto y al menos `reps` repeticiones. */
function cumple(v: Vez, series: number, reps: number, margen = 0): boolean {
  const buenas = v.series.filter((x) => (x.kg ?? 0) >= v.top && (x.reps ?? 0) >= reps + margen);
  return buenas.length >= series;
}

/** Repeticiones medias de las series objetivo claramente por debajo del objetivo. */
function seQuedaCorto(v: Vez, series: number, reps: number): boolean {
  const s = v.series.slice(0, series);
  const media = s.reduce((a, x) => a + (x.reps ?? 0), 0) / s.length;
  return media < reps - Math.max(2, Math.round(reps * 0.15));
}

/** Objetivo (series × reps) de un ejercicio en tus rutinas de la semana (el primero que aparezca). */
function objetivos(rutinas: Rutina[], semana: (string | null)[]): Map<string, { series: number; reps: number }> {
  const enSemana = new Set(semana.filter(Boolean));
  const orden = [...rutinas].sort((a, b) => Number(enSemana.has(b.id)) - Number(enSemana.has(a.id)));
  const r = new Map<string, { series: number; reps: number }>();
  for (const rut of orden) for (const x of rut.ejercicios) if (!r.has(x.id)) r.set(x.id, { series: x.series, reps: x.reps });
  return r;
}

/** Semanas seguidas con algún entreno (la semana en curso no rompe la racha). */
function rachaSemanas(historial: Sesion[], hoy: Date): number {
  const semanas = new Set(historial.map((s) => inicioSemana(new Date(s.inicio)).getTime()));
  const lunes = inicioSemana(hoy);
  if (!semanas.has(lunes.getTime())) lunes.setDate(lunes.getDate() - 7);
  let n = 0;
  while (semanas.has(lunes.getTime())) {
    n++;
    lunes.setDate(lunes.getDate() - 7);
  }
  return n;
}

/** Analiza tus rutinas e historial y devuelve las sugerencias, las más útiles primero. */
export function analizar(
  { rutinas, semana, historial }: { rutinas: Rutina[]; semana: (string | null)[]; historial: Sesion[] },
  hoy = new Date(),
): Analisis {
  const sugerencias: Sugerencia[] = [];
  const objs = objetivos(rutinas, semana);
  const enRutinas = new Set(rutinas.flatMap((r) => r.ejercicios.map((x) => x.id)));
  let conDatos = 0;
  let atascados = 0;
  let progresan = 0;

  for (const [id, { series, reps }] of objs) {
    const info = EJERCICIOS_POR_ID[id];
    if (!info) continue;
    const veces = vecesEjercicio(historial, id);
    if (veces.length < MIN_SESIONES) continue;
    conDatos++;
    const ult = veces[veces.length - 1];
    const ant = veces[veces.length - 2];
    if (hoy.getTime() - ult.fecha > VIGENCIA_MS) continue;
    const base = `${id}:${ult.sesionId}`;
    const sinPeso = info.medida === 'tiempo' || (info.corporal && ult.top <= 0);
    const listo = cumple(ult, series, reps) && cumple(ant, series, reps) && ult.top >= ant.top;
    const holgado = cumple(ult, series, reps, reps >= 15 ? 3 : 2);

    if (sinPeso) {
      if (!listo) continue;
      const paso = info.medida === 'tiempo' ? 10 : 2;
      const nuevas = Math.min(LIMITES.reps[1], reps + paso);
      if (nuevas === reps) continue;
      const unidad = info.medida === 'tiempo' ? 's' : 'reps';
      sugerencias.push({
        id: `subir-reps:${base}`, tipo: 'subir-reps', ejercicioId: id,
        titulo: `${info.nombre}: sube a ${nuevas} ${unidad}`,
        detalle: `Has completado ${series} × ${reps} ${unidad} las dos últimas veces. Es buen momento para pedir un poco más.`,
        accion: { tipo: 'reps', ejercicioId: id, reps: nuevas },
      });
      continue;
    }

    if (listo || holgado) {
      progresan++;
      const kg = ult.top + salto(historial, id);
      sugerencias.push({
        id: `subir-peso:${base}`, tipo: 'subir-peso', ejercicioId: id,
        titulo: `${info.nombre}: sube a ${kgTexto(kg)}`,
        detalle: holgado && !listo
          ? `La última vez te sobraron repeticiones con ${kgTexto(ult.top)}. Prueba ${series} × ${reps} con ${kgTexto(kg)}.`
          : `Has hecho ${series} × ${reps} con ${kgTexto(ult.top)} dos veces seguidas. Prueba ${series} × ${reps} con ${kgTexto(kg)}; si no salen todas, no pasa nada: repite hasta que salgan.`,
        accion: { tipo: 'objetivo', ejercicioId: id, kg, desde: ult.top },
      });
      continue;
    }

    if (seQuedaCorto(ult, series, reps) && seQuedaCorto(ant, series, reps)) {
      atascados++;
      const media = Math.round([...ult.series.slice(0, series), ...ant.series.slice(0, series)]
        .reduce((a, x) => a + (x.reps ?? 0), 0) / (Math.min(series, ult.series.length) + Math.min(series, ant.series.length)));
      if (reps >= 12 && media >= LIMITES.reps[0]) {
        const nuevas = Math.max(6, Math.min(reps - 2, media));
        sugerencias.push({
          id: `ajustar-reps:${base}`, tipo: 'ajustar-reps', ejercicioId: id,
          titulo: `${info.nombre}: baja a ${series} × ${nuevas}`,
          detalle: `Las dos últimas veces te quedaste en unas ${media} repeticiones de ${reps}. Con un objetivo de ${nuevas} podrás mantener el peso y completar todas las series.`,
          accion: { tipo: 'reps', ejercicioId: id, reps: nuevas },
        });
      } else if (ult.top > 0) {
        const kg = Math.max(0, ult.top - salto(historial, id));
        sugerencias.push({
          id: `bajar-peso:${base}`, tipo: 'bajar-peso', ejercicioId: id,
          titulo: `${info.nombre}: prueba con ${kgTexto(kg)}`,
          detalle: `Las dos últimas veces no llegaste a ${reps} repeticiones con ${kgTexto(ult.top)}. Con un poco menos de peso completarás las series y volverás a subir pronto.`,
          accion: { tipo: 'objetivo', ejercicioId: id, kg, desde: ult.top },
        });
      }
      continue;
    }

    // Estancado: en las 3 últimas sesiones no has mejorado tu mejor marca de antes.
    if (veces.length >= 5) {
      const recientes = veces.slice(-3);
      const antes = Math.max(...veces.slice(0, -3).map((v) => v.rm));
      const ahora = Math.max(...recientes.map((v) => v.rm));
      if (ahora <= antes * 1.005) {
        atascados++;
        const alt = sustitutos(id, historial, [...enRutinas], 8, 'parecido').find((s) => s.parecido === 'mismo-movimiento');
        sugerencias.push({
          id: `estancado:${base}`, tipo: 'estancado', ejercicioId: id,
          titulo: alt ? `${info.nombre}: cámbialo por ${alt.ejercicio.nombre}` : `${info.nombre}: cambia el estímulo`,
          detalle: alt
            ? `Llevas 3 sesiones sin superar tu mejor marca. Pasar a otro ejercicio del mismo movimiento${MOVIMIENTOS[alt.ejercicio.id] ? `, ${NOMBRE_EQUIPO[MOVIMIENTOS[alt.ejercicio.id].equipo]},` : ''} suele desbloquear el progreso.`
            : `Llevas 3 sesiones sin superar tu mejor marca. Prueba unas semanas con otro rango, por ejemplo ${series} × ${Math.max(5, reps - 3)} con algo más de peso.`,
          accion: alt ? { tipo: 'sustituir', ejercicioId: id, nuevoId: alt.ejercicio.id } : null,
        });
      }
    }
  }

  // Volumen semanal por músculo según la semana planificada.
  if (historial.length >= MIN_ENTRENOS_VOLUMEN) sugerencias.push(...volumen(rutinas, semana, historial));

  // Muchas semanas seguidas y varios ejercicios atascados: semana suave.
  const racha = rachaSemanas(historial, hoy);
  // Solo si hay más ejercicios atascados que avanzando (si casi todo sube, no hace falta).
  if (racha >= 8 && atascados >= 2 && atascados > progresan) {
    sugerencias.push({
      id: `descarga:${inicioSemana(hoy).getTime()}`, tipo: 'descarga',
      titulo: 'Toca una semana más suave',
      detalle: `Llevas ${racha} semanas seguidas entrenando y ${atascados} ejercicios sin avanzar. Una semana con menos peso (un 10 % menos) y una serie menos por ejercicio ayuda a recuperar y volver con fuerza.`,
      accion: null,
    });
  }

  const orden: Record<TipoSugerencia, number> = {
    'subir-peso': 0, 'subir-reps': 1, 'bajar-peso': 2, 'ajustar-reps': 3, 'estancado': 4, 'anadir-ejercicio': 5, 'descarga': 6,
  };
  sugerencias.sort((a, b) => orden[a.tipo] - orden[b.tipo]);
  return { sugerencias, conDatos, total: objs.size };
}

function volumen(rutinas: Rutina[], semana: (string | null)[], historial: Sesion[]): Sugerencia[] {
  const porId = new Map(rutinas.map((r) => [r.id, r]));
  const dias = semana.flatMap((id) => (id && porId.get(id)?.ejercicios.length ? [porId.get(id)!] : []));
  if (!dias.length) return [];
  const series = new Map<Musculo, number>();
  for (const r of dias)
    for (const x of r.ejercicios) {
      const m = EJERCICIOS_POR_ID[x.id]?.musculo;
      if (m) series.set(m, (series.get(m) ?? 0) + x.series);
    }
  const enRutinas = new Set(rutinas.flatMap((r) => r.ejercicios.map((x) => x.id)));
  const hechos = new Set(historial.flatMap((s) => s.ejercicios.map((e) => e.id)));
  // Material que más usas: se prefiere para el ejercicio nuevo.
  const usos = new Map<string, number>();
  for (const id of enRutinas) {
    const eq = MOVIMIENTOS[id]?.equipo;
    if (eq) usos.set(eq, (usos.get(eq) ?? 0) + 1);
  }
  const favorito = [...usos.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const unicas = [...new Map(dias.map((r) => [r.id, r])).values()];

  const r: Sugerencia[] = [];
  for (const [musculo, minimo] of Object.entries(MINIMO_SEMANAL) as [Musculo, number][]) {
    const tiene = series.get(musculo) ?? 0;
    if (tiene >= minimo) continue;
    const candidato = EJERCICIOS
      .filter((e) => e.musculo === musculo && !enRutinas.has(e.id))
      .map((e) => ({
        e,
        p: (hechos.has(e.id) ? 10 : 0) + (MOVIMIENTOS[e.id]?.equipo === favorito ? 5 : 0) + (e.medida ? 0 : 3),
      }))
      .sort((a, b) => b.p - a.p)[0]?.e;
    if (!candidato) continue;
    const zona = SUPERIOR.includes(musculo) ? SUPERIOR : INFERIOR.includes(musculo) ? INFERIOR : null;
    const total = (x: Rutina) => x.ejercicios.reduce((a, e) => a + e.series, 0);
    const trabajaZona = (x: Rutina) => !zona || x.ejercicios.some((e) => zona.includes(EJERCICIOS_POR_ID[e.id]?.musculo as Musculo));
    const yaTiene = (x: Rutina) => x.ejercicios.some((e) => EJERCICIOS_POR_ID[e.id]?.musculo === musculo);
    const rutina = [...unicas]
      .filter((x) => x.ejercicios.length < 60)
      .sort((a, b) => Number(trabajaZona(b)) - Number(trabajaZona(a)) || Number(yaTiene(a)) - Number(yaTiene(b)) || total(a) - total(b))[0];
    if (!rutina) continue;
    const mov = MOVIMIENTOS[candidato.id];
    const reps = candidato.medida === 'tiempo' ? 30 : musculo === 'Gemelo' || mov?.aislamiento ? 12 : 10;
    const anadir = Math.max(2, Math.min(4, minimo - tiene));
    r.push({
      id: `anadir-ejercicio:${musculo}:${tiene}`, tipo: 'anadir-ejercicio', ejercicioId: candidato.id,
      titulo: `${musculo}: añade ${candidato.nombre}`,
      detalle: `Tu semana tiene ${tiene === 0 ? 'ninguna serie' : tiene === 1 ? '1 serie' : `${tiene} series`} de ${musculo.toLowerCase()}. Con ${anadir} × ${reps}${candidato.medida === 'tiempo' ? ' s' : ''} de ${candidato.nombre} en «${rutina.nombre}» quedará más equilibrada.`,
      accion: { tipo: 'anadir', rutinaId: rutina.id, ejercicioId: candidato.id, series: anadir, reps },
    });
  }
  return r;
}

/** Sugerencias que no has descartado con «Ahora no». */
export function visibles(a: Analisis, ocultas: string[]): Sugerencia[] {
  const fuera = new Set(ocultas);
  return a.sugerencias.filter((s) => !fuera.has(s.id));
}

/** Peso de partida propuesto por ejercicio (subir o bajar), para rellenar la próxima sesión. */
export function pesosObjetivo(sugerencias: Sugerencia[]): Record<string, number> {
  const r: Record<string, number> = {};
  for (const s of sugerencias) if (s.accion?.tipo === 'objetivo') r[s.accion.ejercicioId] = s.accion.kg;
  return r;
}

/** Aplica una sugerencia a tus rutinas. Las de peso no tocan las rutinas (se usan al empezar). */
export function aplicar(rutinas: Rutina[], accion: Accion): Rutina[] {
  switch (accion.tipo) {
    case 'objetivo':
      return rutinas;
    case 'reps':
      return rutinas.map((r) => ({
        ...r,
        ejercicios: r.ejercicios.map((x) => (x.id === accion.ejercicioId ? { ...x, reps: accion.reps } : x)),
      }));
    case 'sustituir':
      return rutinas.map((r) => (r.ejercicios.some((x) => x.id === accion.nuevoId) ? r : {
        ...r,
        ejercicios: r.ejercicios.map((x) => (x.id === accion.ejercicioId ? { ...x, id: accion.nuevoId } : x)),
      }));
    case 'anadir':
      return rutinas.map((r) => (r.id !== accion.rutinaId || r.ejercicios.some((x) => x.id === accion.ejercicioId) ? r : {
        ...r,
        ejercicios: [...r.ejercicios, { id: accion.ejercicioId, series: accion.series, reps: accion.reps }],
      }));
  }
}

export interface EjercicioPlan {
  id: string;
  series: number;
  reps: number;
  /** Peso propuesto (null: sin datos o sin pesas). */
  kg: number | null;
  /** Diferencia con la última vez (positiva: sube). */
  cambio: number;
}

export interface PlanProximo {
  rutina: Rutina;
  /** 0 = hoy, 1 = mañana… */
  enDias: number;
  ejercicios: EjercicioPlan[];
}

/**
 * Próximo entreno de tu semana con el peso propuesto para cada ejercicio: el de la última vez,
 * ajustado con las sugerencias de peso que no hayas descartado. Si hoy ya entrenaste la rutina
 * del día, mira a partir de mañana.
 */
export function planProximo(
  { rutinas, semana, historial }: { rutinas: Rutina[]; semana: (string | null)[]; historial: Sesion[] },
  pesos: Record<string, number>,
  hoy = new Date(),
): PlanProximo | null {
  const dia = (hoy.getDay() + 6) % 7;
  const medianoche = new Date(hoy);
  medianoche.setHours(0, 0, 0, 0);
  const hechaHoy = (id: string) => historial.some((s) => s.rutinaId === id && s.inicio >= medianoche.getTime());
  for (let d = 0; d < 7; d++) {
    const rutina = rutinas.find((r) => r.id === semana[(dia + d) % 7]);
    if (!rutina?.ejercicios.length || (d === 0 && hechaHoy(rutina.id))) continue;
    return {
      rutina,
      enDias: d,
      ejercicios: rutina.ejercicios.map((x) => {
        const veces = vecesEjercicio(historial, x.id);
        const ult = veces[veces.length - 1];
        const antes = ult && ult.top > 0 ? ult.top : null;
        const kg = pesos[x.id] ?? antes;
        return { id: x.id, series: x.series, reps: x.reps, kg, cambio: kg != null && antes != null ? kg - antes : 0 };
      }),
    };
  }
  return null;
}

export { nombre as nombreEjercicio };

/** Peso de partida de cada ejercicio al empezar una rutina (sugerencias vigentes y no descartadas). */
export function pesosParaEmpezar(
  e: { rutinas: Rutina[]; semana: (string | null)[]; historial: Sesion[]; sugerenciasOcultas: string[] },
  hoy = new Date(),
): Record<string, number> {
  return pesosObjetivo(visibles(analizar(e, hoy), e.sugerenciasOcultas));
}
