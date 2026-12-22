// Motor de Mancu en 3D: un único contexto WebGL2 (fuera de la página) que pinta cada vista y la
// copia a su propio lienzo 2D. Así la ficha y la lista del calentamiento comparten el mismo
// contexto (Safari limita cuántos puede haber a la vez). Mancu es la malla de Blender
// (mancu.bin, precacheada por el service worker), deformada con sus huesos en la GPU.

import mancuUrl from './mancu.bin?url';
import { BYTES_VERTICE, ejeMuneca, leerMalla, matricesHuesos, mediosHombros, munecas, type Malla } from './malla3d.ts';
import {
  FRAGMENTOS_LUZ, FRAGMENTOS_SUELO, FRAGMENTOS_VACIO, VERTICES_PIEL, VERTICES_SOLIDO, VERTICES_SUELO,
} from './mancu.glsl.ts';
import { cruz, largo, por, resta, suma, unidad, type Equipo3D, type Pose3D, type V3, TAN_MEDIA } from './mancu3d.ts';

export interface Escena {
  pose: Pose3D;
  equipo: Equipo3D;
  /** Bits de los músculos iluminados (mancu3d.ts → GRUPOS). */
  activos: number;
  camara: V3;
  objetivo: V3;
  suelo: boolean;
}

/** Esfera que envuelve a Mancu y su material (encuadra la luz que da las sombras). */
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
  for (const c of eq.cajas) meter(c.c, Math.hypot(c.h[0], c.h[1], c.h[2]));
  for (const d of eq.discos) meter(d.c, d.r + d.h);
  const c: V3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  return [...c, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2 + 0.02];
}

// ---- Matrices 4×4 por columnas

type M4 = Float32Array;
function multiplicar(a: M4, b: M4): M4 {
  const r = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let f = 0; f < 4; f++) {
      r[c * 4 + f] = a[f] * b[c * 4] + a[4 + f] * b[c * 4 + 1] + a[8 + f] * b[c * 4 + 2] + a[12 + f] * b[c * 4 + 3];
    }
  }
  return r;
}
function mirar(ojo: V3, objetivo: V3): M4 {
  const z = unidad(resta(ojo, objetivo));
  const x = unidad(cruz([0, 1, 0], z));
  const y = cruz(z, x);
  const d = (v: V3) => v[0] * ojo[0] + v[1] * ojo[1] + v[2] * ojo[2];
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -d(x), -d(y), -d(z), 1]);
}
function perspectiva(tanMedia: number, aspecto: number, cerca: number, lejos: number): M4 {
  const f = 1 / tanMedia;
  return new Float32Array([f / aspecto, 0, 0, 0, 0, f, 0, 0, 0, 0, (lejos + cerca) / (cerca - lejos), -1, 0, 0, (2 * lejos * cerca) / (cerca - lejos), 0]);
}
function ortogonal(r: number, cerca: number, lejos: number): M4 {
  return new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (lejos - cerca), 0, 0, 0, -(lejos + cerca) / (lejos - cerca), 1]);
}
/** Pieza unitaria → mundo: ejes con su escala y centro; y la matriz de sus normales. */
function colocar(ejes: [V3, number][], c: V3): [M4, Float32Array] {
  const m = new Float32Array(16);
  const n = new Float32Array(9);
  ejes.forEach(([e, s], i) => {
    for (let k = 0; k < 3; k++) { m[i * 4 + k] = e[k] * s; n[i * 3 + k] = e[k] / s; }
  });
  m[12] = c[0]; m[13] = c[1]; m[14] = c[2]; m[15] = 1;
  return [m, n];
}
/** Base ortonormal (x, y, z) con la `y` dada. */
function base(y: V3): [V3, V3, V3] {
  const x = unidad(cruz(Math.abs(y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], y));
  return [x, y, cruz(x, y)];
}

// ---- Piezas unitarias del material (posición y normal por vértice)

interface Pieza { vao: WebGLVertexArrayObject; n: number }

function esferaUnidad(): [number[], number[]] {
  const v: number[] = [];
  const t: number[] = [];
  const S = 16;
  const A = 10;
  for (let i = 0; i <= A; i++) {
    const th = (i / A) * Math.PI;
    for (let j = 0; j <= S; j++) {
      const ph = (j / S) * Math.PI * 2;
      const p = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      v.push(...p, ...p);
    }
  }
  for (let i = 0; i < A; i++) {
    for (let j = 0; j < S; j++) {
      const a = i * (S + 1) + j;
      const b = a + S + 1;
      t.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return [v, t];
}
function cilindroUnidad(): [number[], number[]] {
  const v: number[] = [];
  const t: number[] = [];
  const S = 20;
  for (let j = 0; j <= S; j++) {
    const a = (j / S) * Math.PI * 2;
    const x = Math.cos(a);
    const z = Math.sin(a);
    v.push(x, -1, z, x, 0, z, x, 1, z, x, 0, z);
  }
  for (let j = 0; j < S; j++) { const a = j * 2; const b = a + 2; t.push(a, a + 1, b, b, a + 1, b + 1); }
  for (const y of [-1, 1]) {
    const centro = v.length / 6;
    v.push(0, y, 0, 0, y, 0);
    for (let j = 0; j <= S; j++) {
      const a = (j / S) * Math.PI * 2;
      v.push(Math.cos(a), y, Math.sin(a), 0, y, 0);
    }
    for (let j = 0; j < S; j++) t.push(centro, centro + 1 + j, centro + 2 + j);
  }
  return [v, t];
}
function cajaUnidad(): [number[], number[]] {
  const v: number[] = [];
  const t: number[] = [];
  for (let eje = 0; eje < 3; eje++) {
    for (const s of [-1, 1]) {
      const n = [0, 0, 0]; n[eje] = s;
      const u = [0, 0, 0]; u[(eje + 1) % 3] = 1;
      const w = [0, 0, 0]; w[(eje + 2) % 3] = 1;
      const b = v.length / 6;
      for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        v.push(n[0] + u[0] * a + w[0] * c, n[1] + u[1] * a + w[1] * c, n[2] + u[2] * a + w[2] * c, ...n);
      }
      t.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  return [v, t];
}

const EQUIPO = [0.16, 0.17, 0.2].map((c) => c ** 2.2);
const LUZ = unidad([0.55, 0.85, 0.6]);
const SOMBRA = 1024;

interface Programa { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }

export class Motor {
  readonly lienzo: HTMLCanvasElement;
  /** Se cumple cuando la malla está cargada (falla si no se puede). */
  readonly listo: Promise<void>;
  perdido = false;
  private gl: WebGL2RenderingContext;
  private avisos = new Set<() => void>();
  private malla: Malla | null = null;
  private piel: WebGLVertexArrayObject | null = null;
  private piezas!: Record<'esfera' | 'cilindro' | 'caja' | 'suelo', Pieza>;
  private prog!: Record<'piel' | 'pielSombra' | 'solido' | 'solidoSombra' | 'suelo', Programa>;
  private sombra!: { fb: WebGLFramebuffer; tex: WebGLTexture };
  private matrices = new Float32Array(16 * 12);
  private medios = new Float32Array(16 * 2);
  private brazos = new Float32Array(16 * 2);
  private giros = new Float32Array(2);
  private munecas = new Float32Array(4);

  constructor() {
    this.lienzo = document.createElement('canvas');
    this.lienzo.width = 2;
    this.lienzo.height = 2;
    const gl = this.lienzo.getContext('webgl2', { antialias: true, depth: true, stencil: false, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('Sin WebGL2');
    this.gl = gl;
    this.preparar();
    this.lienzo.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.perdido = true;
      for (const f of this.avisos) f();
    });
    this.listo = fetch(mancuUrl)
      .then((r) => { if (!r.ok) throw new Error(`mancu.bin: ${r.status}`); return r.arrayBuffer(); })
      .then((datos) => this.subir(leerMalla(datos)));
  }

  private programa(vs: string, fs: string, atributos: string[]): Programa {
    const gl = this.gl;
    const sombreador = (tipo: number, fuente: string) => {
      const s = gl.createShader(tipo);
      if (!s) throw new Error('Sin shader');
      gl.shaderSource(s, fuente);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'Shader');
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sombreador(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sombreador(gl.FRAGMENT_SHADER, fs));
    atributos.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? 'Programa');
    const cache = new Map<string, WebGLUniformLocation | null>();
    return {
      p,
      u: (n) => {
        if (!cache.has(n)) cache.set(n, gl.getUniformLocation(p, n));
        return cache.get(n) ?? null;
      },
    };
  }

  private pieza([v, t]: [number[], number[]], porVertice = 6): Pieza {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, porVertice === 6 ? 3 : 2, gl.FLOAT, false, porVertice * 4, 0);
    if (porVertice === 6) {
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(t), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, n: t.length };
  }

  private preparar() {
    const gl = this.gl;
    const PIEL = ['aPos', 'aNormal', 'aHuesos', 'aPesos', 'aExtra', 'aAgarre', 'aNormalCerrada'];
    const SOLIDO = ['aPos', 'aNormal'];
    this.prog = {
      piel: this.programa(VERTICES_PIEL, FRAGMENTOS_LUZ, PIEL),
      pielSombra: this.programa(VERTICES_PIEL, FRAGMENTOS_VACIO, PIEL),
      solido: this.programa(VERTICES_SOLIDO, FRAGMENTOS_LUZ, SOLIDO),
      solidoSombra: this.programa(VERTICES_SOLIDO, FRAGMENTOS_VACIO, SOLIDO),
      suelo: this.programa(VERTICES_SUELO, FRAGMENTOS_SUELO, ['aPos']),
    };
    this.piezas = {
      esfera: this.pieza(esferaUnidad()),
      cilindro: this.pieza(cilindroUnidad()),
      caja: this.pieza(cajaUnidad()),
      suelo: this.pieza([[-1, -1, 1, -1, 1, 1, -1, 1], [0, 2, 1, 0, 3, 2]], 2),
    };
    // Mapa de sombras: la profundidad vista desde la luz, comparada con filtro (PCF).
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SOMBRA, SOMBRA);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.sombra = { fb, tex };
  }

  private subir(m: Malla) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, m.vertices, gl.STATIC_DRAW);
    const B = BYTES_VERTICE;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.SHORT, false, B, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.BYTE, true, B, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribIPointer(2, 4, gl.UNSIGNED_BYTE, B, 12);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, B, 16);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, false, B, 20);
    gl.enableVertexAttribArray(5);
    gl.vertexAttribPointer(5, 4, gl.SHORT, false, B, 24);
    gl.enableVertexAttribArray(6);
    gl.vertexAttribPointer(6, 4, gl.BYTE, true, B, 32);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.triangulos, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.piel = vao;
    this.malla = m;
  }

  /** Avisa si se pierde el contexto (la vista vuelve a la animación 2D). */
  alPerder(f: () => void) {
    this.avisos.add(f);
    return () => { this.avisos.delete(f); };
  }

  /** Mancu y su material, con los programas dados (luz o sombra). */
  private figura(malla: Malla, pielP: Programa, solidoP: Programa, vp: M4, e: Escena) {
    const gl = this.gl;
    gl.useProgram(pielP.p);
    gl.uniformMatrix4fv(pielP.u('uVP'), false, vp);
    gl.uniform3fv(pielP.u('uMin'), malla.cabecera.min);
    gl.uniform3fv(pielP.u('uExtension'), resta(malla.cabecera.max, malla.cabecera.min));
    gl.uniformMatrix4fv(pielP.u('uHuesos'), false, this.matrices);
    gl.uniformMatrix4fv(pielP.u('uMedio'), false, this.medios);
    gl.uniformMatrix4fv(pielP.u('uBrazo'), false, this.brazos);
    gl.uniform2fv(pielP.u('uGiroBrazo'), this.giros);
    gl.uniform1i(pielP.u('uActivos'), e.activos);
    gl.uniform1f(pielP.u('uEscalaAgarre'), malla.cabecera.agarre);
    gl.uniform2fv(pielP.u('uAgarre'), e.pose.agarre ?? [0, 0]);
    gl.uniform4fv(pielP.u('uMunecas'), this.munecas);
    const tronco = malla.cabecera.huesos[0];
    gl.uniform1f(pielP.u('uCurva'), e.pose.curva ?? 0);
    gl.uniform1f(pielP.u('uTroncoL'), largo(resta(tronco.b, tronco.a)));
    gl.uniform3fv(pielP.u('uArribaR'), tronco.marco.slice(3, 6));
    gl.uniform3fv(pielP.u('uAdelanteR'), tronco.marco.slice(6, 9));
    const j = malla.cabecera.juntas;
    gl.uniform3fv(pielP.u('uHombroR'), [...j.hombroD, ...j.hombroI]);
    gl.uniform3fv(pielP.u('uCodoR'), [...j.codoD, ...j.codoI]);
    gl.uniform3fv(pielP.u('uMunecaR'), [...j.munecaD, ...j.munecaI]);
    gl.uniform3fv(pielP.u('uFlexR'), [...ejeMuneca(malla.cabecera, 'D'), ...ejeMuneca(malla.cabecera, 'I')]);
    gl.bindVertexArray(this.piel);
    gl.drawElements(gl.TRIANGLES, malla.triangulos.length, gl.UNSIGNED_SHORT, 0);

    gl.useProgram(solidoP.p);
    gl.uniformMatrix4fv(solidoP.u('uVP'), false, vp);
    gl.uniform3fv(solidoP.u('uColor'), EQUIPO);
    const poner = (pieza: Pieza, [modelo, normales]: [M4, Float32Array]) => {
      gl.uniformMatrix4fv(solidoP.u('uModelo'), false, modelo);
      gl.uniformMatrix3fv(solidoP.u('uNormales'), false, normales);
      gl.bindVertexArray(pieza.vao);
      gl.drawElements(gl.TRIANGLES, pieza.n, gl.UNSIGNED_SHORT, 0);
    };
    const { esfera: bola, cilindro, caja } = this.piezas;
    for (const c of e.equipo.capsulas) {
      const eje = resta(c.b, c.a);
      const l = largo(eje);
      const [x, y, z] = base(l > 1e-5 ? unidad(eje) : [0, 1, 0]);
      if (l > 1e-5) poner(cilindro, colocar([[x, c.r], [y, l / 2], [z, c.r]], suma(c.a, por(eje, 0.5))));
      for (const q of [c.a, c.b]) poner(bola, colocar([[x, c.r], [y, c.r], [z, c.r]], q));
    }
    for (const c of e.equipo.cajas) poner(caja, colocar([[c.u, c.h[0]], [cruz(c.e, c.u), c.h[1]], [c.e, c.h[2]]], c.c));
    for (const d of e.equipo.discos) {
      const [x, y, z] = base(unidad(d.e));
      poner(cilindro, colocar([[x, d.r], [y, d.h], [z, d.r]], d.c));
    }
    gl.bindVertexArray(null);
  }

  /** Pinta la escena en un lienzo 2D de `destino.width × destino.height` píxeles. */
  pintar(e: Escena, destino: HTMLCanvasElement) {
    const malla = this.malla;
    if (this.perdido || !malla) return;
    const gl = this.gl;
    const w = destino.width;
    const h = destino.height;
    if (this.lienzo.width < w || this.lienzo.height < h) {
      this.lienzo.width = Math.max(this.lienzo.width, w);
      this.lienzo.height = Math.max(this.lienzo.height, h);
    }
    matricesHuesos(e.pose, malla.cabecera, this.matrices);
    mediosHombros(e.pose, malla.cabecera, this.matrices, this.medios, this.brazos, this.giros);
    munecas(e.pose, malla.cabecera, this.munecas);

    // Sombras: la escena vista desde la luz, encuadrada en la esfera que la envuelve.
    const [cx, cy, cz, r] = esfera(e.pose, e.equipo);
    const centro: V3 = [cx, cy, cz];
    const luzVP = multiplicar(ortogonal(r, r, 3 * r), mirar(suma(centro, por(LUZ, 2 * r)), centro));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sombra.fb);
    gl.viewport(0, 0, SOMBRA, SOMBRA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2, 4);
    this.figura(malla, this.prog.pielSombra, this.prog.solidoSombra, luzVP, e);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // La vista.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const vp = multiplicar(perspectiva(TAN_MEDIA, w / h, 0.05, 30), mirar(e.camara, e.objetivo));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sombra.tex);
    for (const p of [this.prog.piel, this.prog.solido, this.prog.suelo]) {
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(p.u('uLuzVP'), false, luzVP);
      gl.uniform1i(p.u('uSombra'), 0);
      gl.uniform1f(p.u('uTexel'), 1 / SOMBRA);
      gl.uniform3fv(p.u('uCam'), e.camara);
      gl.uniform3fv(p.u('uLuz'), LUZ);
    }
    this.figura(malla, this.prog.piel, this.prog.solido, vp, e);
    if (e.suelo) {
      const s = this.prog.suelo;
      gl.useProgram(s.p);
      gl.uniformMatrix4fv(s.u('uVP'), false, vp);
      gl.uniform3fv(s.u('uCentro'), [e.objetivo[0], 0, e.objetivo[2]]);
      gl.uniform1f(s.u('uRadio'), 1.4);
      // Contacto: bajo la planta de cada pie (el tobillo está a 6,6 cm del suelo).
      gl.uniform3fv(s.u('uPies'), e.pose.tobillo.flatMap((t, i) => {
        const c = suma(t, por(e.pose.pie[i], 0.05));
        return [c[0], c[1] - 0.066, c[2]];
      }));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.bindVertexArray(this.piezas.suelo.vao);
      gl.drawElements(gl.TRIANGLES, this.piezas.suelo.n, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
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
      motor?.listo.catch(() => { motor = null; });
    } catch {
      motor = null;
    }
  }
  if (motor?.perdido) motor = null;
  return motor;
}
