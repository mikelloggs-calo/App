// Lógica pura del formulario de perfil: texto de los campos ↔ Perfil, y validación.
import { LIMITES_PERFIL, type Actividad, type Estilo, type Objetivo, type Perfil, type Sexo } from '../../lib/nutricion.ts';

/** Borrador sin guardar (sessionStorage): sobrevive a un toque accidental en la barra de pestañas. */
export const CLAVE_BORRADOR = 'app-entreno-compra-v1:borrador-perfil';

/** Lo que el usuario está escribiendo (los números como texto para admitir coma y campos vacíos). */
export interface Borrador {
  nombre: string;
  sexo: Sexo;
  edad: string;
  altura: string;
  peso: string;
  pesoObjetivo: string;
  actividad: Actividad;
  objetivo: Objetivo;
  estilo: Estilo;
  comidasDia: 3 | 4;
}

export type CampoNumerico = 'edad' | 'altura' | 'peso' | 'pesoObjetivo';
export type Errores = Partial<Record<CampoNumerico, string>>;

const numeroTexto = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1, useGrouping: false });

export function perfilABorrador(p: Perfil): Borrador {
  return {
    nombre: p.nombre ?? '',
    sexo: p.sexo,
    edad: String(p.edad),
    altura: String(p.alturaCm),
    peso: numeroTexto(p.pesoKg),
    pesoObjetivo: p.pesoObjetivoKg != null ? numeroTexto(p.pesoObjetivoKg) : '',
    actividad: p.actividad,
    objetivo: p.objetivo,
    estilo: p.estilo,
    comidasDia: p.comidasDia,
  };
}

/** Lee un número escrito a la española ("72,5") o a la inglesa ("72.5"). null si no es un número. */
export function leerDecimal(texto: string): number | null {
  const limpio = texto.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(limpio) && !/^\d+\.$/.test(limpio)) return null;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

function comprobar(texto: string, limites: { min: number; max: number }, unidad: string, que: string, entero = false): [number | null, string | undefined] {
  if (!texto.trim()) return [null, `Escribe tu ${que}.`];
  const n = leerDecimal(texto);
  if (n == null) return [null, `Escribe solo números${entero ? '' : ' (puedes usar coma decimal)'}.`];
  if (entero && !Number.isInteger(n)) return [null, 'Escríbela sin decimales.'];
  if (n < limites.min || n > limites.max) return [null, `Debe estar entre ${limites.min} y ${limites.max} ${unidad}.`];
  return [n, undefined];
}

/** Valida el borrador. Si no hay errores devuelve el perfil listo para guardar. */
export function validarBorrador(b: Borrador): { perfil: Perfil | null; errores: Errores } {
  const errores: Errores = {};
  const [edad, eEdad] = comprobar(b.edad, LIMITES_PERFIL.edad, 'años', 'edad', true);
  const [altura, eAltura] = comprobar(b.altura, LIMITES_PERFIL.alturaCm, 'cm', 'altura');
  const [peso, ePeso] = comprobar(b.peso, LIMITES_PERFIL.pesoKg, 'kg', 'peso');
  if (eEdad) errores.edad = eEdad;
  if (eAltura) errores.altura = eAltura;
  if (ePeso) errores.peso = ePeso;

  let pesoObjetivo: number | undefined;
  if (b.pesoObjetivo.trim()) {
    const [po, ePo] = comprobar(b.pesoObjetivo, LIMITES_PERFIL.pesoKg, 'kg', 'peso objetivo');
    if (ePo) errores.pesoObjetivo = ePo;
    else pesoObjetivo = Math.round(po! * 10) / 10;
  }

  if (edad == null || altura == null || peso == null || Object.keys(errores).length) return { perfil: null, errores };

  const perfil: Perfil = {
    sexo: b.sexo,
    edad,
    alturaCm: Math.round(altura),
    pesoKg: Math.round(peso * 10) / 10,
    actividad: b.actividad,
    objetivo: b.objetivo,
    estilo: b.estilo,
    comidasDia: b.comidasDia,
  };
  const nombre = b.nombre.trim();
  if (nombre) perfil.nombre = nombre;
  if (pesoObjetivo != null) perfil.pesoObjetivoKg = pesoObjetivo;
  return { perfil, errores };
}

/** ¿Hay diferencias entre lo escrito y lo guardado? */
export function hayCambios(b: Borrador, guardado: Perfil): boolean {
  const original = perfilABorrador(guardado);
  return (Object.keys(original) as (keyof Borrador)[]).some((k) => {
    const a = b[k];
    const o = original[k];
    if (typeof a === 'string' && typeof o === 'string') {
      if (a.trim() === o.trim()) return false;
      // "72.5" y "72,5" son el mismo número
      const na = leerDecimal(a);
      const no = leerDecimal(o);
      return na == null || no == null || na !== no;
    }
    return a !== o;
  });
}
