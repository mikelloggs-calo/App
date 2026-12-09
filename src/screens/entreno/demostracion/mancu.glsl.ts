// Sombreadores de Mancu en 3D. El cuerpo es la malla de Blender (malla3d.ts) deformada en la GPU
// con sus 12 huesos (cada vértice, hasta 4 con pesos); el material son piezas sencillas (cilindros,
// esferas y cajas). La luz es la de siempre: una principal con sombra (mapa de sombras), relleno,
// cielo con la oclusión horneada en Blender, contraluz y un brillo suave.

/** Piel: posición cuantizada a la caja de la malla, normal, huesos, pesos y (material, músculo, fuerza, oclusión). */
export const VERTICES_PIEL = `#version 300 es
in vec4 aPos;
in vec4 aNormal;
in uvec4 aHuesos;
in vec4 aPesos;
in vec4 aExtra;
uniform vec3 uMin, uExtension;
uniform mat4 uHuesos[12];
uniform mat4 uVP;
uniform int uActivos;
out vec3 vPos;
out vec3 vN;
out vec3 vBase;
out float vOclusion;
out float vBrillo;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  vec4 p = vec4(uMin + (aPos.xyz + 32768.0) / 65535.0 * uExtension, 1.0);
  mat4 M = uHuesos[aHuesos.x] * aPesos.x + uHuesos[aHuesos.y] * aPesos.y + uHuesos[aHuesos.z] * aPesos.z + uHuesos[aHuesos.w] * aPesos.w;
  vec4 w = M * p;
  vPos = w.xyz;
  vN = mat3(M) * aNormal.xyz;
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
