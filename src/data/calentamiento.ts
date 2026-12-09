// Calentamiento antes de cada ejercicio: estiramientos DINÁMICOS (movilidad en movimiento, sin
// aguantar la postura) y series de aproximación con poco peso. Los estiramientos estáticos largos
// justo antes de levantar pueden restar algo de fuerza; esos quedan mejor al terminar.
import type { MusculoFigura } from '../screens/entreno/demostracion/figura.ts';
import { MOVIMIENTOS, type Patron } from './movimientos.ts';

export interface Estiramiento {
  id: string;
  nombre: string;
  /** Cuántas veces o cuánto tiempo. */
  cantidad: string;
  pasos: string[];
  /** Zona que moviliza (se ilumina en la animación). */
  zona: MusculoFigura[];
}

export const ESTIRAMIENTOS: Estiramiento[] = [
  {
    id: 'brazos-cruzados', nombre: 'Abrir y cruzar brazos', cantidad: '10 veces', zona: ['pecho', 'hombro'],
    pasos: ['De pie, abre los brazos a la altura del pecho.', 'Crúzalos por delante y vuelve a abrir, sin forzar al final.'],
  },
  {
    id: 'pasar-palo', nombre: 'Pasar el palo por encima', cantidad: '8 veces', zona: ['hombro', 'pecho'],
    pasos: ['Sujeta un palo o una goma con las manos muy separadas.', 'Súbelo por delante hasta encima de la cabeza con los brazos estirados y vuelve.', 'Si tira mucho, separa más las manos.'],
  },
  {
    id: 'gato-camello', nombre: 'Gato y camello', cantidad: '8 veces', zona: ['espalda', 'core'],
    pasos: ['A cuatro patas, manos bajo los hombros y rodillas bajo la cadera.', 'Redondea la espalda mirando al ombligo y luego húndela mirando al frente.'],
  },
  {
    id: 'balanceo-pierna', nombre: 'Balanceo de pierna', cantidad: '10 por pierna', zona: ['femoral', 'gluteo', 'cuadriceps'],
    pasos: ['Apóyate en una pared o máquina con una mano.', 'Balancea la pierna adelante y atrás, cada vez un poco más alto, sin dar tirones.'],
  },
  {
    id: 'balanceo-lateral', nombre: 'Balanceo lateral de pierna', cantidad: '10 por pierna', zona: ['aductores', 'gluteo'],
    pasos: ['Apóyate de frente en una pared o máquina.', 'Balancea la pierna hacia fuera y por delante de la otra.'],
  },
  {
    id: 'sentadilla-sin-peso', nombre: 'Sentadilla sin peso', cantidad: '10 veces', zona: ['cuadriceps', 'gluteo'],
    pasos: ['Brazos al frente y pies al ancho de los hombros.', 'Baja despacio hasta donde puedas con la espalda recta y sube.'],
  },
  {
    id: 'bisagra-sin-peso', nombre: 'Bisagra de cadera sin peso', cantidad: '10 veces', zona: ['femoral', 'gluteo'],
    pasos: ['Manos en el pecho y rodillas un poco dobladas.', 'Lleva la cadera atrás inclinando el tronco con la espalda recta y vuelve.'],
  },
  {
    id: 'rodilla-pared', nombre: 'Rodilla a la pared', cantidad: '10 por pierna', zona: ['gemelo'],
    pasos: ['Frente a una pared, un pie delante a un palmo de ella.', 'Lleva la rodilla hacia la pared sin levantar el talón y vuelve.'],
  },
  {
    id: 'puente-sin-peso', nombre: 'Puente de glúteo sin peso', cantidad: '10 veces', zona: ['gluteo'],
    pasos: ['Boca arriba con las rodillas dobladas.', 'Sube la cadera apretando el glúteo y baja despacio.'],
  },
  {
    id: 'bicho-muerto', nombre: 'Bicho muerto suave', cantidad: '6 por lado', zona: ['core'],
    pasos: ['Boca arriba, brazos al techo y rodillas dobladas en el aire.', 'Estira un brazo y la pierna contraria sin despegar la zona lumbar.'],
  },
];

const POR_ID: Record<string, Estiramiento> = Object.fromEntries(ESTIRAMIENTOS.map((e) => [e.id, e]));

/** Estiramientos de cada patrón de movimiento, del más general al más concreto. */
const POR_PATRON: Record<Patron, string[]> = {
  'empuje-horizontal': ['brazos-cruzados', 'pasar-palo'],
  'empuje-inclinado': ['brazos-cruzados', 'pasar-palo'],
  aperturas: ['brazos-cruzados', 'pasar-palo'],
  'empuje-vertical': ['pasar-palo', 'brazos-cruzados'],
  'elevacion-lateral': ['pasar-palo', 'brazos-cruzados'],
  'deltoide-posterior': ['brazos-cruzados', 'pasar-palo'],
  'tiron-vertical': ['pasar-palo', 'gato-camello'],
  'tiron-horizontal': ['gato-camello', 'brazos-cruzados'],
  pullover: ['pasar-palo', 'gato-camello'],
  'curl-biceps': ['brazos-cruzados'],
  'extension-triceps': ['pasar-palo'],
  sentadilla: ['rodilla-pared', 'balanceo-pierna', 'sentadilla-sin-peso'],
  'unilateral-pierna': ['balanceo-pierna', 'rodilla-pared', 'sentadilla-sin-peso'],
  'extension-rodilla': ['balanceo-pierna', 'sentadilla-sin-peso'],
  bisagra: ['gato-camello', 'balanceo-pierna', 'bisagra-sin-peso'],
  'flexion-rodilla': ['balanceo-pierna', 'bisagra-sin-peso'],
  'empuje-cadera': ['balanceo-pierna', 'puente-sin-peso'],
  abduccion: ['balanceo-lateral', 'puente-sin-peso'],
  aduccion: ['balanceo-lateral', 'sentadilla-sin-peso'],
  gemelo: ['rodilla-pared'],
  'core-estabilidad': ['gato-camello', 'bicho-muerto'],
  'core-flexion': ['gato-camello', 'bicho-muerto'],
};

/** Estiramientos para estos ejercicios, sin repetir y en orden de aparición. */
export function estiramientosDe(ejercicioIds: string[]): Estiramiento[] {
  const vistos = new Set<string>();
  const r: Estiramiento[] = [];
  for (const id of ejercicioIds) {
    const mov = MOVIMIENTOS[id];
    for (const e of mov ? POR_PATRON[mov.patron] : []) {
      if (!vistos.has(e)) {
        vistos.add(e);
        r.push(POR_ID[e]);
      }
    }
  }
  return r;
}

/** Duración aproximada (unos 40 s por estiramiento): «1 min», «unos 2 min»… */
export function tiempoCalentamiento(n: number): string {
  const min = Math.max(1, Math.round((n * 40) / 60));
  return min === 1 ? '1 min' : `unos ${min} min`;
}

export interface SerieAproximacion {
  /** Fracción del peso de trabajo. */
  pct: number;
  reps: number;
  /** Kilos ya redondeados; null si no sabemos el peso de trabajo. */
  kg: number | null;
}

/**
 * Series de aproximación antes de las de trabajo (no se apuntan). Ejercicios sin pesas: ninguna.
 * Aislamiento: una ligera. Multiarticulares: dos (y tres si el peso es alto). Los kilos se
 * redondean al salto de tu máquina o barra; se quitan las que no queden por debajo del de trabajo.
 */
export function seriesAproximacion(ejercicioId: string, kgTrabajo: number | null, salto = 2.5): SerieAproximacion[] {
  const mov = MOVIMIENTOS[ejercicioId];
  if (!mov || mov.equipo === 'corporal') return [];
  const plan: [number, number][] = mov.aislamiento
    ? [[0.5, 10]]
    : kgTrabajo != null && kgTrabajo >= 60 ? [[0.5, 8], [0.7, 5], [0.85, 2]] : [[0.5, 8], [0.75, 3]];
  if (kgTrabajo == null || kgTrabajo <= 0) return plan.map(([pct, reps]) => ({ pct, reps, kg: null }));
  const paso = salto > 0 ? salto : 2.5;
  const r: SerieAproximacion[] = [];
  for (const [pct, reps] of plan) {
    const kg = Math.max(paso, Math.round((kgTrabajo * pct) / paso) * paso);
    if (kg < kgTrabajo && !r.some((x) => x.kg === kg)) r.push({ pct, reps, kg });
  }
  return r;
}
