// Física de los gestos: un muelle amortiguado que hereda la velocidad del dedo, y la resistencia
// («goma») al arrastrar más allá del límite. Sin DOM, para poder probarlo.

export interface EstadoMuelle {
  /** Posición actual (px). */
  x: number;
  /** Velocidad actual (px/s). */
  v: number;
}

/**
 * Avanza el muelle `dt` segundos hacia `objetivo`. `duracion` es el tiempo aproximado en asentarse
 * y `rebote` va de 0 (sin rebote) a 1, como en los muelles de iOS.
 */
export function pasoMuelle({ x, v }: EstadoMuelle, objetivo: number, dt: number, duracion = 0.36, rebote = 0): EstadoMuelle {
  const w = (2 * Math.PI) / duracion;
  const k = w * w;
  const c = 2 * (1 - rebote) * w;
  // Pasos de 1 ms: estable aunque se pierda algún fotograma.
  const n = Math.max(1, Math.ceil(dt * 1000));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    v += (-k * (x - objetivo) - c * v) * h;
    x += v * h;
  }
  return { x, v };
}

/** ¿Ya está parado en su sitio? */
export const asentado = ({ x, v }: EstadoMuelle, objetivo: number) => Math.abs(x - objetivo) < 0.5 && Math.abs(v) < 20;

/** Resistencia al pasar del límite: cuanto más tiras, menos avanza (nunca llega a `tope`). */
export const goma = (exceso: number, tope = 90) => (exceso * tope * 0.55) / (tope + 0.55 * exceso);

/** Velocidad (px/ms) de las últimas muestras del dedo. */
export function velocidad(muestras: readonly { t: number; y: number }[], ventana = 90): number {
  const u = muestras[muestras.length - 1];
  if (!u) return 0;
  const a = muestras.find((m) => u.t - m.t <= ventana);
  return !a || a === u || u.t === a.t ? 0 : (u.y - a.y) / (u.t - a.t);
}

/**
 * ¿Soltar aquí cierra la hoja? Cuenta la distancia (40 % de su alto) o un gesto rápido hacia abajo;
 * si al soltar el dedo ya iba hacia arriba, la hoja se queda.
 */
export function debeCerrar(y: number, alto: number, v: number): boolean {
  if (v < -0.1) return false;
  return v > 0.45 || y > alto * 0.4;
}
