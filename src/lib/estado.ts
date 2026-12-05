// Estado de la app guardado en el propio iPhone (localStorage).
import { useCallback, useEffect, useState } from 'react';
import { RUTINAS_INICIALES, SEMANA_INICIAL, type Rutina } from '../data/ejercicios.ts';
import type { Precios } from './compra.ts';
import type { Sesion } from './entreno.ts';
import { PERFIL_INICIAL, normalizarPerfil, type Perfil } from './nutricion.ts';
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
  };
}

function cargar(): Estado {
  try {
    const crudo = localStorage.getItem(CLAVE);
    if (crudo) return limpiar(JSON.parse(crudo));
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
  const datos = JSON.parse(texto);
  if (!datos || datos.version !== 1 || !Array.isArray(datos.historial)) throw new Error('No es una copia de esta app');
  return limpiar(datos);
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

export type EstadoPrecios = { precios: Precios | null; error: string | null; cargando: boolean };

export function usePrecios(): EstadoPrecios {
  const [st, setSt] = useState<EstadoPrecios>({ precios: null, error: null, cargando: true });
  useEffect(() => {
    let vivo = true;
    fetch('./data/precios.json', { cache: 'no-cache' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((precios: Precios) => vivo && setSt({ precios, error: null, cargando: false }))
      .catch((e: Error) => vivo && setSt({ precios: null, error: e.message, cargando: false }));
    return () => {
      vivo = false;
    };
  }, []);
  return st;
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
