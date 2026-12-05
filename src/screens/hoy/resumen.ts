// Cálculos de la pestaña Hoy (sin React, para poder probarlos).
import { EJERCICIOS_POR_ID, type Rutina } from '../../data/ejercicios.ts';
import { costeGramos, lineaCompra, listaCompra, type Precios } from '../../lib/compra.ts';
import { estadisticas, inicioSemana, unoRM, type Sesion } from '../../lib/entreno.ts';
import { DIAS, LETRAS, hoyIndice, type Estado } from '../../lib/estado.ts';
import { calcularDia, calcularSemana, ingredientesSemana, momentosDelDia } from '../../lib/plan.ts';

const DIA_MS = 86_400_000;

/** Personas para las que se cocina (perfiles antiguos pueden no tenerlo). */
export const raciones = (estado: Estado) => estado.perfil.raciones ?? 1;

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** "Sábado, 5 de diciembre" */
export function fechaLarga(d: Date): string {
  return mayuscula(d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
}

/** "Buenos días, Ana" / "Buenas tardes" según la hora. */
export function saludo(nombre: string | null, ahora = new Date()): string {
  const h = ahora.getHours();
  const base = h >= 6 && h < 14 ? 'Buenos días' : h >= 14 && h < 21 ? 'Buenas tardes' : 'Buenas noches';
  return nombre ? `${base}, ${nombre}` : base;
}

/** Nombre del perfil, si otro módulo lo ha añadido y no está vacío. */
export function nombrePerfil(perfil: Estado['perfil']): string | null {
  if (!('nombre' in perfil)) return null;
  const n = (perfil as { nombre?: unknown }).nombre;
  return typeof n === 'string' && n.trim() ? n.trim() : null;
}

export function rutinaDelDia(estado: Estado, dia: number): Rutina | null {
  const id = estado.semana[dia];
  return id ? (estado.rutinas.find((r) => r.id === id) ?? null) : null;
}

const medianoche = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export type EstadoDia = 'hecho' | 'hoy' | 'planificado' | 'sin-hacer' | 'descanso';

export interface DiaSemana {
  indice: number;
  nombre: string;
  letra: string;
  fecha: Date;
  rutina: Rutina | null;
  estado: EstadoDia;
}

/** Los 7 días de la semana actual con su estado y el recuento de entrenos. */
export function semanaEntreno(estado: Estado, ahora = new Date()) {
  const lunes = inicioSemana(ahora);
  const hoy = hoyIndice(ahora);
  // En el primer uso (sin historial) no marcamos como "sin hacer" los días que ya han pasado.
  const conHistorial = estado.historial.length > 0;
  const dias: DiaSemana[] = DIAS.map((nombre, i) => {
    const fecha = new Date(lunes);
    fecha.setDate(lunes.getDate() + i);
    const desde = fecha.getTime();
    const hasta = new Date(fecha);
    hasta.setDate(fecha.getDate() + 1);
    const hecho = estado.historial.some((s) => s.inicio >= desde && s.inicio < hasta.getTime());
    const rutina = rutinaDelDia(estado, i);
    let e: EstadoDia;
    if (hecho) e = 'hecho';
    else if (i === hoy) e = 'hoy';
    else if (!rutina) e = 'descanso';
    else e = i < hoy && conHistorial ? 'sin-hacer' : 'planificado';
    return { indice: i, nombre, letra: LETRAS[i], fecha, rutina, estado: e };
  });
  const hechos = dias.filter((d) => d.estado === 'hecho').length;
  const planificados = dias.filter((d) => d.rutina).length;
  return { dias, hechos, planificados };
}

/** Próximo día con rutina después de hoy (como mucho, el mismo día de la semana que viene). */
export function proximoEntreno(estado: Estado, hoy: number): { enDias: number; dia: number; rutina: Rutina } | null {
  for (let k = 1; k <= 7; k++) {
    const dia = (hoy + k) % 7;
    const rutina = rutinaDelDia(estado, dia);
    if (rutina) return { enDias: k, dia, rutina };
  }
  return null;
}

export function cuandoProximo(enDias: number, dia: number): string {
  if (enDias === 1) return 'mañana';
  if (enDias === 7) return `el ${DIAS[dia].toLowerCase()} que viene`;
  return `el ${DIAS[dia].toLowerCase()}`;
}

/** ¿Hay alguna sesión guardada que empezara hoy? */
export function entrenadoHoy(historial: Sesion[], ahora = new Date()): boolean {
  const desde = medianoche(ahora).getTime();
  return historial.some((s) => s.inicio >= desde && s.inicio < desde + DIA_MS);
}

/** "48 min", "1 h 05 min" */
export function duracion(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}

/** "Hoy", "Ayer", "Hace 3 días" o "12 nov". */
export function fechaRelativa(t: number, ahora = new Date()): string {
  const dias = Math.round((medianoche(ahora).getTime() - medianoche(new Date(t)).getTime()) / DIA_MS);
  if (dias <= 0) return 'Hoy';
  if (dias === 1) return 'Ayer';
  if (dias < 7) return `Hace ${dias} días`;
  const f = new Date(t);
  const opciones: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
  if (f.getFullYear() !== ahora.getFullYear()) opciones.year = 'numeric';
  return f.toLocaleDateString('es-ES', opciones).replace('.', '');
}

export function ultimoEntreno(historial: Sesion[]) {
  if (!historial.length) return null;
  const s = historial.reduce((a, b) => (b.inicio > a.inicio ? b : a));
  const st = estadisticas(s);
  return { sesion: s, volumen: st.volumen, series: st.hechas, records: st.records, ms: s.fin ? s.fin - s.inicio : null };
}

export interface ResumenCompra {
  pendientes: number;
  total: number;
  /** Productos que en tu supermercado no tienen precio */
  sinPrecio: number;
  cadena: string;
  /** Otra cadena más barata en los productos que tienen las dos */
  alternativa: { nombre: string; ahorro: number; productos: number } | null;
}

/**
 * Lo que queda por comprar de la lista semanal. Sin precios devuelve el total a null
 * (sigue contando los productos pendientes).
 */
export function resumenCompra(estado: Estado, precios: Precios | null): { pendientes: number; precios: ResumenCompra | null } {
  const semana = calcularSemana(estado.plan, momentosDelDia(estado.perfil.comidasDia), raciones(estado));
  const necesidades = ingredientesSemana(semana);
  const pendientesIng: Record<string, number> = {};
  for (const [id, g] of Object.entries(necesidades)) if (g > 0 && !estado.marcados[id]) pendientesIng[id] = g;
  const extras = estado.extras.filter((x) => !estado.marcados[x.id]).length;
  const pendientes = Object.keys(pendientesIng).length + extras;
  if (!precios || !Object.keys(pendientesIng).length) return { pendientes, precios: null };

  const lineas = listaCompra(precios, estado.cadena, pendientesIng, estado.elecciones);
  const total = lineas.reduce((a, l) => a + (l.coste ?? 0), 0);
  const sinPrecio = lineas.filter((l) => l.coste == null).length;
  const cadena = precios.cadenas.find((c) => c.id === estado.cadena)?.nombre ?? estado.cadena;

  // Comparamos con cada otra cadena solo en los productos que tienen precio en las dos
  // (con el producto más barato de cada una), para no comparar cestas incompletas.
  const ids = Object.keys(pendientesIng);
  const costes = (c: string) => Object.fromEntries(ids.map((id) => [id, lineaCompra(precios, c, id, pendientesIng[id]).coste]));
  const propios = costes(estado.cadena);
  const conPrecio = ids.filter((id) => propios[id] != null).length;
  let alternativa: ResumenCompra['alternativa'] = null;
  for (const c of precios.cadenas) {
    if (c.id === estado.cadena) continue;
    const otros = costes(c.id);
    const comunes = ids.filter((id) => propios[id] != null && otros[id] != null);
    if (!comunes.length || comunes.length < conPrecio / 2) continue;
    const ahorro = comunes.reduce((t, id) => t + (propios[id] ?? 0) - (otros[id] ?? 0), 0);
    if (ahorro >= 0.5 && (!alternativa || ahorro > alternativa.ahorro)) alternativa = { nombre: c.nombre, ahorro, productos: comunes.length };
  }
  return { pendientes, precios: { pendientes, total, sinPrecio, cadena, alternativa } };
}

/** Recetas de hoy y, si hay precios, lo que cuesta aproximadamente cocinarlas en tu supermercado. */
export function comidasHoy(estado: Estado, hoy: number, precios: Precios | null) {
  const dia = calcularDia(estado.plan[hoy] ?? {}, momentosDelDia(estado.perfil.comidasDia), raciones(estado));
  if (!precios || !dia.comidas.length) return { comidas: dia.comidas, coste: null };
  let total = 0;
  let sinPrecio = 0;
  for (const c of dia.comidas)
    for (const [id, g] of c.gramos) {
      const v = costeGramos(precios, estado.cadena, id, g);
      if (v == null) sinPrecio++;
      else total += v;
    }
  return { comidas: dia.comidas, coste: { total, sinPrecio } };
}

// ---------------------------------------------------------------------------
// Cifras de entreno (solo entreno: nada de peso corporal ni comida).

/** Primer ejercicio de la sesión con series sin hacer (para "Sigue con…"). */
export function siguienteEjercicio(sesion: Sesion): string | null {
  const ej = sesion.ejercicios.find((e) => e.series.some((s) => !s.hecha));
  return ej ? (EJERCICIOS_POR_ID[ej.id]?.nombre ?? ej.id) : null;
}

/**
 * Semanas seguidas (de lunes a domingo) con al menos un entreno. La semana en curso
 * suma si ya tiene entreno, pero no rompe la racha si aún no lo tiene.
 */
export function rachaSemanas(historial: Sesion[], ahora = new Date()): number {
  const semanas = new Set(historial.map((s) => inicioSemana(new Date(s.inicio)).getTime()));
  const lunes = inicioSemana(ahora);
  if (!semanas.has(lunes.getTime())) lunes.setDate(lunes.getDate() - 7);
  let racha = 0;
  while (semanas.has(lunes.getTime())) {
    racha++;
    lunes.setDate(lunes.getDate() - 7);
  }
  return racha;
}

/** Entrenos empezados en el mes natural de `ahora`. */
export function entrenosMes(historial: Sesion[], ahora = new Date()): number {
  return historial.filter((s) => {
    const f = new Date(s.inicio);
    return f.getFullYear() === ahora.getFullYear() && f.getMonth() === ahora.getMonth();
  }).length;
}

export const DIAS_RECORDS = 30;

/**
 * Ejercicios en los que has superado tu mejor marca anterior en los últimos 30 días
 * (1RM estimado con carga; repeticiones en los de peso corporal). La primera vez que
 * haces un ejercicio no cuenta como récord: no hay marca que superar.
 */
export function recordsRecientes(historial: Sesion[], ahora = new Date()): string[] {
  const desde = medianoche(ahora);
  desde.setDate(desde.getDate() - DIAS_RECORDS);
  const mejor = new Map<string, number>();
  const batidos = new Set<string>();
  for (const s of [...historial].sort((a, b) => a.inicio - b.inicio)) {
    const enSesion = new Map<string, number>();
    for (const ej of s.ejercicios)
      for (const x of ej.series) {
        if (!x.hecha || !x.reps) continue;
        const [clave, valor] = x.kg ? [ej.id, unoRM(x.kg, x.reps)] : [`${ej.id}:corporal`, x.reps];
        enSesion.set(clave, Math.max(enSesion.get(clave) ?? 0, valor));
      }
    for (const [clave, valor] of enSesion) {
      const antes = mejor.get(clave);
      if (antes != null && valor > antes && s.inicio >= desde.getTime()) batidos.add(clave.split(':')[0]);
      if (antes == null || valor > antes) mejor.set(clave, valor);
    }
  }
  return [...batidos].map((id) => EJERCICIOS_POR_ID[id]?.nombre ?? id);
}

export function cifrasEntreno(historial: Sesion[], ahora = new Date()) {
  return {
    racha: rachaSemanas(historial, ahora),
    mes: entrenosMes(historial, ahora),
    records: recordsRecientes(historial, ahora),
  };
}
