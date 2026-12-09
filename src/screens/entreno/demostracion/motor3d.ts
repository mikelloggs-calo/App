// Motor de Mancu en 3D: un único contexto WebGL2 (fuera de la página) que pinta cada vista y la
// copia a su propio lienzo 2D. Así la ficha y la lista del calentamiento comparten el mismo
// contexto (Safari limita cuántos puede haber a la vez).

import { FRAGMENTOS, VERTICES } from './mancu.glsl.ts';
import { MAX, cruz, huesos, por, punto, resta, suma, unidad, type Equipo3D, type Pose3D, type V3 } from './mancu3d.ts';

export interface Escena {
  pose: Pose3D;
  equipo: Equipo3D;
  /** Bits de los músculos iluminados (mancu3d.ts → GRUPOS). */
  activos: number;
  camara: V3;
  objetivo: V3;
  suelo: boolean;
}

const UNIFORMES = [
  'uRes', 'uCam', 'uObjetivo', 'uEsfera', 'uSuelo', 'uTorso', 'uPelvis', 'uCabezaM', 'uCabeza', 'uA', 'uB', 'uM', 'uPie',
  'uActivos', 'uNCaps', 'uCapA', 'uCapB', 'uNCajas', 'uCajaC', 'uCajaU', 'uCajaE', 'uCajaH', 'uNDiscos', 'uDiscoC', 'uDiscoE',
] as const;
type Uniforme = (typeof UNIFORMES)[number];

/** Esfera que envuelve a Mancu y su material: fuera de ella el rayo no busca nada. */
function esfera(p: Pose3D, eq: Equipo3D): [number, number, number, number] {
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  const meter = (q: V3, r: number) => {
    for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], q[i] - r); max[i] = Math.max(max[i], q[i] + r); }
  };
  const arriba = unidad(resta(p.cuello, p.pelvis));
  meter(p.pelvis, 0.3); meter(suma(p.cuello, por(arriba, 0.2)), 0.25);
  for (const q of [...p.hombro, ...p.codo, ...p.mano, ...p.cadera, ...p.rodilla]) meter(q, 0.18);
  p.tobillo.forEach((q, i) => { meter(q, 0.15); meter(suma(q, por(p.pie[i], 0.17)), 0.12); });
  for (const c of eq.capsulas) { meter(c.a, c.r); meter(c.b, c.r); }
  for (const c of eq.cajas) {
    const n = cruz(c.e, c.u);
    for (const k of [-1, 1]) for (const j of [-1, 1]) for (const l of [-1, 1]) {
      meter(suma(suma(suma(c.c, por(c.u, k * c.h[0])), por(n, j * c.h[1])), por(c.e, l * c.h[2])), 0);
    }
  }
  for (const d of eq.discos) { meter(d.c, d.r + d.h); }
  const c: V3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  return [...c, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2 + 0.02];
}

export class Motor {
  readonly lienzo: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private u = {} as Record<Uniforme, WebGLUniformLocation | null>;
  perdido = false;
  private avisos = new Set<() => void>();

  constructor() {
    this.lienzo = document.createElement('canvas');
    this.lienzo.width = 2;
    this.lienzo.height = 2;
    const gl = this.lienzo.getContext('webgl2', { antialias: false, depth: false, stencil: false, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('Sin WebGL2');
    this.gl = gl;
    this.preparar();
    this.lienzo.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.perdido = true;
      for (const f of this.avisos) f();
    });
  }

  private preparar() {
    const gl = this.gl;
    const sombreador = (tipo: number, fuente: string) => {
      const s = gl.createShader(tipo);
      if (!s) throw new Error('Sin shader');
      gl.shaderSource(s, fuente);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'Shader');
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sombreador(gl.VERTEX_SHADER, VERTICES));
    gl.attachShader(prog, sombreador(gl.FRAGMENT_SHADER, FRAGMENTOS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(prog) ?? 'Programa');
    gl.useProgram(prog);
    // Un triángulo que cubre todo el lienzo.
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    for (const n of UNIFORMES) this.u[n] = gl.getUniformLocation(prog, n);
  }

  /** Avisa si se pierde el contexto (la vista vuelve a la animación 2D). */
  alPerder(f: () => void) {
    this.avisos.add(f);
    return () => { this.avisos.delete(f); };
  }

  /** Pinta la escena en un lienzo 2D de `destino.width × destino.height` píxeles. */
  pintar(e: Escena, destino: HTMLCanvasElement) {
    if (this.perdido) return;
    const gl = this.gl;
    const w = destino.width;
    const h = destino.height;
    if (this.lienzo.width < w || this.lienzo.height < h) {
      this.lienzo.width = Math.max(this.lienzo.width, w);
      this.lienzo.height = Math.max(this.lienzo.height, h);
    }
    const u = this.u;
    const H = huesos(e.pose);
    gl.viewport(0, 0, w, h);
    gl.uniform2f(u.uRes, w, h);
    gl.uniform3fv(u.uCam, e.camara);
    gl.uniform3fv(u.uObjetivo, e.objetivo);
    gl.uniform4fv(u.uEsfera, esfera(e.pose, e.equipo));
    gl.uniform1i(u.uSuelo, e.suelo ? 1 : 0);
    gl.uniformMatrix3fv(u.uTorso, false, H.torso);
    gl.uniform3fv(u.uPelvis, e.pose.pelvis);
    // Cabeza: su propio marco (puede girar respecto al tronco).
    const ha = unidad(e.pose.cabezaArriba);
    let hf = resta(e.pose.cabezaAdelante, por(ha, punto(e.pose.cabezaAdelante, ha)));
    hf = unidad(hf);
    gl.uniformMatrix3fv(u.uCabezaM, false, [...cruz(ha, hf), ...ha, ...hf]);
    gl.uniform3fv(u.uCabeza, suma(e.pose.cuello, por(ha, 0.14)));
    gl.uniform3fv(u.uA, H.A);
    gl.uniform3fv(u.uB, H.B);
    gl.uniformMatrix3fv(u.uM, false, H.M);
    gl.uniform3fv(u.uPie, H.pies);
    gl.uniform1i(u.uActivos, e.activos);
    const caps = e.equipo.capsulas.slice(0, MAX.capsulas);
    const cajas = e.equipo.cajas.slice(0, MAX.cajas);
    const discos = e.equipo.discos.slice(0, MAX.discos);
    gl.uniform1i(u.uNCaps, caps.length);
    if (caps.length) {
      gl.uniform4fv(u.uCapA, caps.flatMap((c) => [...c.a, c.r]));
      gl.uniform3fv(u.uCapB, caps.flatMap((c) => c.b));
    }
    gl.uniform1i(u.uNCajas, cajas.length);
    if (cajas.length) {
      gl.uniform3fv(u.uCajaC, cajas.flatMap((c) => c.c));
      gl.uniform3fv(u.uCajaU, cajas.flatMap((c) => c.u));
      gl.uniform3fv(u.uCajaE, cajas.flatMap((c) => c.e));
      gl.uniform3fv(u.uCajaH, cajas.flatMap((c) => c.h));
    }
    gl.uniform1i(u.uNDiscos, discos.length);
    if (discos.length) {
      gl.uniform4fv(u.uDiscoC, discos.flatMap((d) => [...d.c, d.r]));
      gl.uniform4fv(u.uDiscoE, discos.flatMap((d) => [...d.e, d.h]));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Copia la esquina pintada (WebGL empieza abajo a la izquierda) al lienzo de la vista.
    const ctx = destino.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.lienzo, 0, this.lienzo.height - h, w, h, 0, 0, w, h);
  }
}

let motor: Motor | null | undefined;

/** El motor compartido, o null si el navegador no puede (sin WebGL2, shader que no compila…). */
export function obtenerMotor(): Motor | null {
  if (motor === undefined) {
    try {
      motor = typeof document === 'undefined' ? null : new Motor();
    } catch {
      motor = null;
    }
  }
  if (motor?.perdido) motor = null;
  return motor;
}
