// Sombreadores de Mancu en 3D. El cuerpo es la malla de Blender (malla3d.ts) deformada en la GPU
// con sus 12 huesos (cada vértice, hasta 4 con pesos); el material son piezas sencillas (cilindros,
// esferas y cajas). La luz es la de siempre: una principal con sombra (mapa de sombras), relleno,
// cielo con la oclusión horneada en Blender, contraluz y un brillo suave.

/**
 * Piel: posición cuantizada a la caja de la malla, normal, huesos, pesos, (material, músculo,
 * fuerza, oclusión) y la mano cerrada (desplazamiento y lado; normal), mezclada con uAgarre.
 */
export const VERTICES_PIEL = `#version 300 es
in vec4 aPos;
in vec4 aNormal;
in uvec4 aHuesos;
in vec4 aPesos;
in vec4 aExtra;
in vec4 aAgarre;
in vec4 aNormalCerrada;
uniform vec3 uMin, uExtension;
uniform float uEscalaAgarre;
uniform vec2 uAgarre;
uniform vec3 uHombroR[2], uCodoR[2], uMunecaR[2], uDoblez[2];
uniform vec2 uGiroMano;
uniform float uCurva, uTroncoL;
uniform vec3 uArribaR, uAdelanteR;
uniform mat4 uHuesos[12];
uniform mat4 uMedio[2];
uniform mat4 uBrazo[2];
uniform vec2 uGiroBrazo;
uniform mat4 uVP;
uniform int uActivos;
out vec3 vPos;
out vec3 vN;
out vec3 vBase;
out float vOclusion;
out float vBrillo;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 girar(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
void main() {
  vec4 p = vec4(uMin + (aPos.xyz + 32768.0) / 65535.0 * uExtension, 1.0);
  float lado = mod(aAgarre.w, 4.0);
  float g = lado > 1.5 ? uAgarre.y : lado > 0.5 ? uAgarre.x : 0.0;
  p.xyz += aAgarre.xyz * uEscalaAgarre * g;
  vec3 n = normalize(mix(aNormal.xyz, aNormalCerrada.xyz, g));
  // Espalda: el tronco se desplaza hacia delante o atrás, más en el medio (forma 4t(1 − t)); la
  // normal se inclina con la pendiente.
  float te = floor(aAgarre.w / 4.0 + 0.01) / 4000.0;
  float we = max(aNormalCerrada.w, 0.0);
  if (we > 0.0 && uCurva != 0.0) {
    p.xyz += uAdelanteR * (uCurva * we * 4.0 * te * (1.0 - te));
    n = normalize(n - uArribaR * (uCurva * we * 4.0 * (1.0 - 2.0 * te) / uTroncoL * dot(n, uAdelanteR)));
  }
  // Muñeca y antebrazo (en reposo, antes de los huesos): la mano se dobla en la muñeca y el
  // antebrazo gira sobre su eje, más cuanto más cerca de la muñeca.
  float t = aPos.w / 32767.0;
  if (t != 0.0) {
    int i = t > 0.0 ? 0 : 1;
    float d = length(uDoblez[i]);
    vec3 dobla = d > 1e-5 ? uDoblez[i] / d : vec3(1.0, 0.0, 0.0);
    d *= max(aNormal.w, 0.0);
    float gi = uGiroMano[i] * abs(t);
    vec3 W = uMunecaR[i];
    vec3 C = uCodoR[i];
    vec3 e = normalize(W - C);
    p.xyz = W + girar(p.xyz - W, dobla, d);
    n = girar(n, dobla, d);
    p.xyz = C + girar(p.xyz - C, e, gi);
    n = girar(n, e, gi);
  }
  mat4 M = uHuesos[aHuesos.x] * aPesos.x + uHuesos[aHuesos.y] * aPesos.y + uHuesos[aHuesos.z] * aPesos.z + uHuesos[aHuesos.w] * aPesos.w;
  // Hombro: entre el tronco y el brazo pasa por el medio hueso, para no aplastarse al subirlo; y el
  // brazo gira sobre sí mismo poco a poco, de nada en el hombro a todo en el codo.
  vec3 deHombro = vec3(0.0); // pesos de tronco, brazo derecho e izquierdo
  for (int k = 0; k < 4; k++) {
    deHombro += aPesos[k] * vec3(aHuesos[k] == 0u, aHuesos[k] == 2u, aHuesos[k] == 4u);
  }
  float brazo = deHombro.y + deHombro.z;
  vec4 delBrazo = vec4(0.0);
  vec3 nBrazo = vec3(0.0);
  if (brazo > 0.0) {
    int l = deHombro.y > deHombro.z ? 0 : 1;
    float total = deHombro.x + brazo;
    float f = brazo / total;
    M -= uHuesos[0] * deHombro.x + uHuesos[2] * deHombro.y + uHuesos[4] * deHombro.z;
    M += total * (uMedio[l] * (1.0 - abs(2.0 * f - 1.0)) + uHuesos[0] * max(0.0, 1.0 - 2.0 * f));
    vec3 S = uHombroR[l];
    vec3 e = uCodoR[l] - S;
    float a = uGiroBrazo[l] * smoothstep(0.1, 0.95, dot(p.xyz - S, e) / dot(e, e));
    e = normalize(e);
    float b = total * max(0.0, 2.0 * f - 1.0);
    delBrazo = uBrazo[l] * vec4(S + girar(p.xyz - S, e, a), 1.0) * b;
    nBrazo = mat3(uBrazo[l]) * girar(n, e, a) * b;
  }
  vec4 w = M * p + delBrazo;
  vPos = w.xyz;
  vN = mat3(M) * n + nBrazo;
  int material = int(aExtra.x + 0.5);
  int musculo = int(aExtra.y + 0.5);
  vec3 base = material == 1 ? lin(vec3(0.1, 0.11, 0.17)) : material == 2 ? vec3(0.92) : lin(vec3(0.38, 0.55, 0.96));
  if (material == 0 && musculo < 13 && (uActivos & (1 << musculo)) != 0) {
    base = mix(base, lin(vec3(0.97, 0.45, 0.2)), aExtra.z / 255.0);
  }
  vBase = base;
  vOclusion = aExtra.w / 255.0;
  vBrillo = material == 2 ? 1.0 : 0.0;
  gl_Position = uVP * w;
}`;

/** Material: piezas unitarias (cilindro, esfera, caja) colocadas con su matriz. */
export const VERTICES_SOLIDO = `#version 300 es
in vec3 aPos;
in vec3 aNormal;
uniform mat4 uModelo;
uniform mat3 uNormales;
uniform mat4 uVP;
uniform vec3 uColor;
out vec3 vPos;
out vec3 vN;
out vec3 vBase;
out float vOclusion;
out float vBrillo;
void main() {
  vec4 w = uModelo * vec4(aPos, 1.0);
  vPos = w.xyz;
  vN = uNormales * aNormal;
  vBase = uColor;
  vOclusion = 1.0;
  vBrillo = 0.0;
  gl_Position = uVP * w;
}`;

export const FRAGMENTOS_LUZ = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vPos;
in vec3 vN;
in vec3 vBase;
in float vOclusion;
in float vBrillo;
uniform vec3 uCam;
uniform vec3 uLuz;
uniform mat4 uLuzVP;
uniform sampler2DShadow uSombra;
uniform float uTexel;
out vec4 color;
float sombra(vec3 p, vec3 n) {
  vec4 q = uLuzVP * vec4(p + n * 0.006, 1.0);
  vec3 c = q.xyz / q.w * 0.5 + 0.5;
  if (any(lessThan(c, vec3(0.0))) || any(greaterThan(c, vec3(1.0)))) return 1.0;
  float s = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture(uSombra, vec3(c.xy + vec2(x, y) * uTexel * 1.5, c.z - 0.0015));
  return s / 9.0;
}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 n = normalize(vN);
  vec3 rd = normalize(vPos - uCam);
  if (dot(n, rd) > 0.0) n = -n;
  float occ = vOclusion;
  float sh = sombra(vPos, n);
  float dif = clamp((dot(n, uLuz) + 0.3) / 1.3, 0.0, 1.0) * mix(0.35, 1.0, sh);
  float fill = clamp(dot(n, normalize(vec3(-0.7, 0.2, 0.5))) * 0.5 + 0.5, 0.0, 1.0);
  float rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
  float sky = 0.5 + 0.5 * n.y;
  vec3 hv = normalize(uLuz - rd);
  float spe = pow(max(dot(n, hv), 0.0), 28.0) * sh;
  vec3 col = vBase * (1.45 * dif + 0.28 * fill + 0.42 * sky * occ) * mix(0.55, 1.0, occ);
  col += vec3(0.9, 0.95, 1.0) * rim * 0.35 * occ;
  col += spe * 0.12;
  col = mix(col, vBase * (0.9 + 0.25 * dif), vBrillo);
  color = vec4(pow(aces(col * 0.95), vec3(1.0 / 2.2)), 1.0);
}`;

/** Suelo transparente: solo la sombra (y un poco de contacto bajo los pies), sobre el fondo de la tarjeta. */
export const VERTICES_SUELO = `#version 300 es
in vec2 aPos;
uniform vec3 uCentro;
uniform float uRadio;
uniform mat4 uVP;
out vec3 vPos;
void main() {
  vPos = uCentro + vec3(aPos.x, 0.0, aPos.y) * uRadio;
  gl_Position = uVP * vec4(vPos, 1.0);
}`;

export const FRAGMENTOS_SUELO = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vPos;
uniform vec3 uCentro;
uniform float uRadio;
uniform mat4 uLuzVP;
uniform sampler2DShadow uSombra;
uniform float uTexel;
uniform vec3 uPies[2];
out vec4 color;
void main() {
  vec4 q = uLuzVP * vec4(vPos, 1.0);
  vec3 c = q.xyz / q.w * 0.5 + 0.5;
  float s = 1.0;
  if (all(greaterThan(c, vec3(0.0))) && all(lessThan(c, vec3(1.0)))) {
    // Sombra blanda: 5 × 5 muestras separadas (cada una ya filtra 2 × 2).
    s = 0.0;
    for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) s += texture(uSombra, vec3(c.xy + vec2(x, y) * uTexel * 3.5, c.z - 0.002));
    s /= 25.0;
  }
  float lejos = smoothstep(0.55, 1.0, length(vPos.xz - uCentro.xz) / uRadio);
  float a = (1.0 - s) * 0.26;
  for (int i = 0; i < 2; i++) {
    vec3 d = vPos - uPies[i];
    float cerca = 1.0 - smoothstep(0.0, 0.12, uPies[i].y);
    a = max(a, exp(-dot(d.xz, d.xz) / 0.006) * 0.3 * cerca);
  }
  a *= 1.0 - lejos;
  color = vec4(0.0, 0.0, 0.0, a);
}`;

/** Pasada de sombra: solo profundidad. */
export const FRAGMENTOS_VACIO = `#version 300 es
precision mediump float;
out vec4 color;
void main() { color = vec4(1.0); }`;
