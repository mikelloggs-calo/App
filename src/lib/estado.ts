// Estado de la app guardado en el propio iPhone (localStorage).
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { RUTINAS_INICIALES, SEMANA_INICIAL, type Rutina } from '../data/ejercicios.ts';
import type { Precios } from './compra.ts';
import { CargadorPrecios, resumirCarga, type IndicePrecios } from './precio.ts';
import type { Sesion } from './entreno.ts';
import { PERFIL_INICIAL, normalizarPerfil, type Perfil } from './nutricion.ts';
import { leerCopia, sanearEstado } from './seguridad.ts';
import { generarPlan, type PlanSemana } from './plan.ts';

export interface Extra {
  id: string;
  nombre: string;
}

/** Tema de color: el del sistema (por defecto), claro u oscuro. */
export type Tema = 'sistema' | 'claro' | 'oscuro';

/** Supermercados de los que se pueden descargar precios (ids de public/data/precios/). */
export const CADENAS_DISPONIBLES: { id: string; nombre: string }[] = [
  { id: 'mercadona', nombre: 'Mercadona' },
  { id: 'dia', nombre: 'Dia' },
  { id: 'carrefour', nombre: 'Carrefour' },
  { id: 'lidl', nombre: 'Lidl' },
  { id: 'aldi', nombre: 'Aldi' },
];

export interface Estado {
  version: 1;
  perfil: Perfil;
  perfilConfigurado: boolean;
  rutinas: Rutina[];
  semana: (string | null)[];
  historial: Sesion[];
  sesion: Sesion | null;
  descansoFin: number | null;
  descansoTotal: number;
  plan: PlanSemana;
  cadena: string;
  marcados: Record<string, boolean>;
  extras: Extra[];
  /** Producto alternativo elegido por ingrediente (índice en la lista de opciones) */
  elecciones: Record<string, number>;
  /** Tema de color elegido en Ajustes */
  tema: Tema;
  /** Supermercados activados en Ajustes: solo se descargan sus precios. `cadena` siempre es uno de ellos. */
  cadenasActivas: string[];
  /** Sugerencias de entreno descartadas con «Ahora no» (ids de src/lib/sugerencias.ts). */
  sugerenciasOcultas: string[];
}

const CLAVE = 'app-entreno-compra-v1';

export function estadoInicial(): Estado {
  return {
    version: 1,
    perfil: PERFIL_INICIAL,
    perfilConfigurado: false,
    rutinas: RUTINAS_INICIALES,
    semana: SEMANA_INICIAL,
    historial: [],
    sesion: null,
    descansoFin: null,
    descansoTotal: 90,
    plan: generarPlan(PERFIL_INICIAL.estilo, PERFIL_INICIAL.comidasDia),
    cadena: 'mercadona',
    marcados: {},
    extras: [],
    elecciones: {},
    tema: 'sistema',
    cadenasActivas: CADENAS_DISPONIBLES.map((c) => c.id),
    sugerenciasOcultas: [],
  };
}

function cargar(): Estado {
  try {
    const crudo = localStorage.getItem(CLAVE);
    if (crudo) return limpiar(sanearEstado(JSON.parse(crudo)));
  } catch {
    // Datos corruptos: empezamos de cero (el usuario puede restaurar una copia).
  }
  return estadoInicial();
}

export type Actualizar = (cambio: Partial<Estado> | ((e: Estado) => Partial<Estado>)) => void;

export function useEstado(): [Estado, Actualizar] {
  const [estado, setEstado] = useState<Estado>(cargar);
  useEffect(() => {
    try {
      localStorage.setItem(CLAVE, JSON.stringify(estado));
    } catch {
      // Sin espacio o modo privado: seguimos en memoria.
    }
  }, [estado]);
  const actualizar = useCallback<Actualizar>((cambio) => {
    setEstado((e) => ({ ...e, ...(typeof cambio === 'function' ? cambio(e) : cambio) }));
  }, []);
  return [estado, actualizar];
}

export function exportarCopia(estado: Estado): string {
  return JSON.stringify(estado, null, 2);
}

export function importarCopia(texto: string): Estado {
  // Tamaño, formato y lista blanca de campos: una copia manipulada no entra tal cual.
  return limpiar(sanearEstado(leerCopia(texto)));
}

/**
 * Une lo guardado con el estado inicial y limpia el perfil: las versiones antiguas guardaban
 * peso, altura y objetivos de calorías, que la app ya no usa y no deben quedarse en el iPhone.
 */
function limpiar(datos: Partial<Estado>): Estado {
  const e = { ...estadoInicial(), ...datos };
  const ids = CADENAS_DISPONIBLES.map((c) => c.id);
  let cadenasActivas = Array.isArray(e.cadenasActivas) ? e.cadenasActivas.filter((c) => ids.includes(c)) : ids;
  if (!cadenasActivas.length) cadenasActivas = ids;
  const cadena = cadenasActivas.includes(e.cadena) ? e.cadena : cadenasActivas[0];
  const tema: Tema = e.tema === 'claro' || e.tema === 'oscuro' ? e.tema : 'sistema';
  return { ...e, perfil: normalizarPerfil(e.perfil), cadenasActivas, cadena, tema };
}

export interface EstadoPrecios {
  precios: Precios | null;
  error: string | null;
  cargando: boolean;
  /** Índice publicado (supermercados, nº de productos y tamaño de cada archivo). */
  indice?: IndicePrecios | null;
  /** Ids de las cadenas activas cuyo archivo no se pudo cargar (las demás funcionan igual). */
  fallidas?: string[];
  /** Ids de las cadenas activas que aún se están descargando. */
  pendientes?: string[];
}

/**
 * Precios del día: descarga data/precios/index.json y solo los archivos de `cadenasActivas`
 * (todas si no se indica), en paralelo. Si cambian las activas, cancela lo que ya no hace
 * falta y no vuelve a pedir lo que ya tiene. `precios.cadenas` solo lleva las cargadas.
 */
export function usePrecios(cadenasActivas?: readonly string[]): EstadoPrecios {
  const [cargador] = useState(() => new CargadorPrecios());
  const foto = useSyncExternalStore(cargador.suscribir, cargador.obtener, cargador.obtener);
  // Clave estable: el array puede ser nuevo en cada render aunque tenga lo mismo.
  const clave = cadenasActivas ? [...new Set(cadenasActivas)].sort().join(',') : null;
  const activas = useMemo(() => (clave == null ? null : clave.split(',').filter(Boolean)), [clave]);

  useEffect(() => {
    cargador.activar(activas);
  }, [cargador, activas]);
  useEffect(() => {
    cargador.iniciar();
    return () => cargador.cerrar();
  }, [cargador]);

  // Una vez enseñados los precios, activar otra cadena no vuelve a mostrar "cargando".
  const [yaMostrado, setYaMostrado] = useState(false);
  const resumen = useMemo(() => resumirCarga(foto, activas, yaMostrado), [foto, activas, yaMostrado]);
  if (resumen.precios && !yaMostrado) setYaMostrado(true);

  return useMemo(
    () => ({ ...resumen, indice: foto.indice }),
    [resumen, foto.indice],
  );
}

/** Re-renderiza cada segundo mientras `activo` (cronómetros). */
export function useReloj(activo: boolean): number {
  const [ahora, setAhora] = useState(Date.now());
  useEffect(() => {
    if (!activo) return;
    const iv = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(iv);
  }, [activo]);
  return ahora;
}

export const hoyIndice = (d = new Date()) => (d.getDay() + 6) % 7;
export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function reloj(seg: number): string {
  seg = Math.max(0, Math.floor(seg));
  const h = Math.floor(seg / 3600);
  const m = Math.floor((seg % 3600) / 60);
  const s = seg % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(s).padStart(2, '0');
}

export const kg = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' kg';
export const entero = (n: number) => Math.round(n).toLocaleString('es-ES');
