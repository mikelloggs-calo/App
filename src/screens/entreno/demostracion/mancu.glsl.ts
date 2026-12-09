// Shader de Mancu en 3D: el cuerpo es una función de distancia (elipsoides y conos redondeados
// unidos con suavidad), pintado con trazado de rayos por esferas. Sin mallas ni texturas: un
// solo triángulo que cubre el lienzo. Huesos y material llegan como uniformes (motor3d.ts).

export const VERTICES = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

export const FRAGMENTOS = `#version 300 es
precision highp float;
out vec4 color;

uniform vec2 uRes;
uniform vec3 uCam, uObjetivo;
uniform vec4 uEsfera;
uniform bool uSuelo;
uniform mat3 uTorso; uniform vec3 uPelvis;
uniform mat3 uCabezaM; uniform vec3 uCabeza;
uniform vec3 uA[8]; uniform vec3 uB[8]; uniform mat3 uM[8];
uniform vec3 uPie[2];
uniform int uActivos;
uniform int uNCaps; uniform vec4 uCapA[12]; uniform vec3 uCapB[12];
uniform int uNCajas; uniform vec3 uCajaC[8]; uniform vec3 uCajaU[8]; uniform vec3 uCajaE[8]; uniform vec3 uCajaH[8];
uniform int uNDiscos; uniform vec4 uDiscoC[8]; uniform vec4 uDiscoE[8];

float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float sdEll(vec3 p, vec3 r) { float k0 = length(p / r); float k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float sdCap(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float sdRoundCone(vec3 p, vec3 a, vec3 b, float r1, float r2) {
  vec3 ba = b - a; float l2 = dot(ba, ba); float rr = r1 - r2; float a2 = l2 - rr * rr; float il2 = 1.0 / l2;
  vec3 pa = p - a; float y = dot(pa, ba); float z = y - l2; vec3 xv = pa * l2 - ba * y; float x2 = dot(xv, xv);
  float y2 = y * y * l2; float z2 = z * z * l2; float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
float sdRBox(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float sdCil(vec3 p, vec3 c, vec3 e, float r, float h) { vec3 q = p - c; float y = dot(q, e); float x = length(q - e * y); vec2 d = abs(vec2(x, y)) - vec2(r, h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }

// Registro de grupos para el color: 0..12 músculos, 13 ojos, 14 pelvis.
bool reg = false;
float gd[15];
void R(int g, float d) { if (reg) gd[g] = min(gd[g], d); }

const float KM = 0.028;
// Lejos de una pieza basta su volumen envolvente: ahorra casi todo el cálculo.
const float LEJOS = 0.08;

float brazo(vec3 p, int i, float d) {
  vec3 a = uA[i], b = uB[i];
  float env = sdCap(p, a, b, 0.12); if (env > LEJOS) return min(d, env);
  float L = length(b - a); vec3 q = transpose(uM[i]) * (p - a);
  d = smin(d, sdRoundCone(p, a, b, 0.054, 0.04), 0.03);
  float bi = sdEll(q - vec3(0.0, 0.6 * L, 0.022), vec3(0.043, 0.11, 0.04)); R(3, bi);
  float tr = sdEll(q - vec3(0.004, 0.42 * L, -0.024), vec3(0.045, 0.12, 0.04)); R(4, tr);
  float de = sdEll(q - vec3(0.018, 0.035, 0.0), vec3(0.066, 0.092, 0.066)); R(2, de);
  d = smin(d, bi, KM); d = smin(d, tr, KM); d = smin(d, de, 0.035);
  return d;
}
float antebrazo(vec3 p, int i, float d) {
  vec3 a = uA[i], b = uB[i];
  vec3 u = normalize(b - a);
  float env = sdCap(p, a, b + u * 0.1, 0.08); if (env > LEJOS) return min(d, env);
  float L = length(b - a); vec3 q = transpose(uM[i]) * (p - a);
  d = smin(d, sdRoundCone(p, a, b, 0.042, 0.028), 0.02);
  float an = sdEll(q - vec3(0.0, 0.28 * L, 0.006), vec3(0.043, 0.1, 0.036)); R(5, an);
  d = smin(d, an, KM);
  float mano = sdEll(q - vec3(0.0, L + 0.05, 0.004), vec3(0.03, 0.058, 0.046));
  return smin(d, mano, 0.02);
}
float muslo(vec3 p, int i, float d) {
  vec3 a = uA[i], b = uB[i];
  float env = sdCap(p, a, b, 0.15); if (env > LEJOS) return min(d, env);
  float L = length(b - a); vec3 q = transpose(uM[i]) * (p - a);
  d = smin(d, sdRoundCone(p, a, b, 0.088, 0.056), 0.04);
  float cu = sdEll(q - vec3(0.0, 0.47 * L, -0.036), vec3(0.072, 0.2, 0.058));
  float vm = sdEll(q - vec3(-0.036, 0.8 * L, -0.022), vec3(0.04, 0.075, 0.042));
  float vl = sdEll(q - vec3(0.042, 0.5 * L, -0.004), vec3(0.046, 0.18, 0.052));
  float cuad = min(cu, min(vm, vl)); R(8, cuad);
  float fe = sdEll(q - vec3(0.0, 0.52 * L, 0.036), vec3(0.064, 0.18, 0.054)); R(9, fe);
  float ad = sdEll(q - vec3(-0.046, 0.24 * L, 0.0), vec3(0.046, 0.14, 0.056)); R(10, ad);
  d = smin(d, cu, KM); d = smin(d, vm, KM); d = smin(d, vl, KM); d = smin(d, fe, KM); d = smin(d, ad, 0.04);
  return d;
}
float tibia(vec3 p, int i, float d, vec3 pie) {
  vec3 a = uA[i], b = uB[i];
  float env = min(sdCap(p, a, b, 0.1), sdCap(p, b, b + pie * 0.17, 0.1)); if (env > LEJOS) return min(d, env);
  float L = length(b - a); mat3 M = uM[i]; vec3 q = transpose(M) * (p - a);
  d = smin(d, sdRoundCone(p, a, b, 0.06, 0.034), 0.02);
  float ge = sdEll(q - vec3(0.0, 0.3 * L, 0.03), vec3(0.058, 0.125, 0.05)); R(11, ge);
  float ti = sdEll(q - vec3(0.014, 0.4 * L, -0.03), vec3(0.022, 0.13, 0.02)); R(12, ti);
  d = smin(d, ge, KM); d = smin(d, ti, KM);
  // Pie: de talón a punta según uPie, con la planta hacia el lado contrario a la tibia.
  vec3 fx = M[0];
  vec3 fz = normalize(pie - fx * dot(pie, fx));
  vec3 fy = cross(fz, fx);
  if (dot(fy, -M[1]) < 0.0) fy = -fy;
  vec3 c = b + fz * 0.055 - fy * 0.052;
  vec3 r = p - c;
  float pf = sdRBox(vec3(dot(r, fx), dot(r, fy), dot(r, fz)), vec3(0.04, 0.026, 0.11), 0.024);
  return smin(d, pf, 0.03);
}

float cuerpo(vec3 p) {
  vec3 arriba = uTorso[1];
  float env = sdCap(p, uPelvis - arriba * 0.16, uPelvis + arriba * 0.5, 0.26); if (env > LEJOS) return env;
  vec3 q = transpose(uTorso) * (p - uPelvis);
  vec3 s = vec3(abs(q.x), q.yz);
  float d = sdEll(q - vec3(0.0, 0.35, -0.005), vec3(0.158, 0.2, 0.108));
  d = smin(d, sdEll(q - vec3(0.0, 0.18, 0.0), vec3(0.128, 0.17, 0.092)), 0.05);
  float pel = sdEll(q - vec3(0.0, 0.02, -0.005), vec3(0.148, 0.11, 0.1)); R(14, pel);
  d = smin(d, pel, 0.05);
  d = smin(d, sdCap(s, vec3(0.04, 0.47, -0.015), vec3(0.17, 0.455, -0.012), 0.06), 0.05);
  vec3 sp = s - vec3(0.072, 0.372, 0.068);
  float cz = cos(0.2), sz = sin(0.2);
  sp.xy = mat2(cz, sz, -sz, cz) * sp.xy;
  float pe = sdRBox(sp, vec3(0.072, 0.045, 0.022), 0.026); R(0, pe);
  float tra = sdEll(s - vec3(0.07, 0.48, -0.035), vec3(0.08, 0.045, 0.05));
  float la = sdEll(s - vec3(0.118, 0.32, -0.045), vec3(0.058, 0.14, 0.05));
  float er = sdEll(s - vec3(0.038, 0.17, -0.07), vec3(0.034, 0.12, 0.03));
  float esp = min(tra, min(la, er)); R(1, esp);
  float ob = sdEll(s - vec3(0.112, 0.17, 0.045), vec3(0.038, 0.09, 0.05));
  float ab = 1e5;
  for (int i = 0; i < 3; i++) {
    float y = 0.275 - float(i) * 0.056;
    ab = min(ab, sdEll(s - vec3(0.03, y, 0.083 - float(i) * 0.002), vec3(0.027, 0.025, 0.016)));
  }
  float core = min(ab, ob); R(6, core);
  float gl = sdEll(s - vec3(0.068, -0.02, -0.07), vec3(0.085, 0.09, 0.066)); R(7, gl);
  d = smin(d, pe, 0.03); d = smin(d, tra, 0.04); d = smin(d, la, 0.035); d = smin(d, er, 0.03);
  d = smin(d, ob, 0.03); d = smin(d, ab, 0.02); d = smin(d, gl, 0.035);
  return d;
}

float cabeza(vec3 p, float d) {
  vec3 base = uPelvis + uTorso[1] * 0.46;
  float env = min(length(p - uCabeza) - 0.16, sdCap(p, base, uCabeza, 0.08)); if (env > LEJOS) return min(d, env);
  vec3 q = transpose(uCabezaM) * (p - uCabeza);
  float h = sdEll(q, vec3(0.098, 0.122, 0.112));
  h = smin(h, sdEll(q - vec3(0.0, -0.05, 0.02), vec3(0.075, 0.07, 0.085)), 0.04);
  vec3 s = vec3(abs(q.x), q.yz);
  // Ojos: la mancuerna del icono (dos discos y la barra), blancos y sin pupilas.
  float ojo = sdCil(s, vec3(0.043, 0.012, 0.098), vec3(0.0, 0.0, 1.0), 0.031, 0.008);
  ojo = min(ojo, sdCap(q, vec3(-0.016, 0.012, 0.111), vec3(0.016, 0.012, 0.111), 0.0095));
  R(13, ojo);
  h = smin(h, ojo, 0.004);
  h = smin(h, sdCap(p, base, uCabeza - uCabezaM[1] * 0.06, 0.052), 0.05);
  return smin(d, h, 0.03);
}

float equipo(vec3 p) {
  float d = 1e5;
  for (int i = 0; i < 12; i++) { if (i >= uNCaps) break; d = min(d, sdCap(p, uCapA[i].xyz, uCapB[i], uCapA[i].w)); }
  for (int i = 0; i < 8; i++) {
    if (i >= uNCajas) break;
    vec3 r = p - uCajaC[i]; vec3 u = uCajaU[i]; vec3 e = uCajaE[i]; vec3 n = cross(e, u); vec3 h = uCajaH[i];
    d = min(d, sdRBox(vec3(dot(r, u), dot(r, n), dot(r, e)), h, min(0.02, min(h.y, h.z) * 0.6)));
  }
  for (int i = 0; i < 8; i++) { if (i >= uNDiscos) break; d = min(d, sdCil(p, uDiscoC[i].xyz, uDiscoE[i].xyz, uDiscoC[i].w, uDiscoE[i].w) - 0.004); }
  return d;
}

float figura(vec3 p) {
  float d = cuerpo(p);
  d = brazo(p, 0, d); d = antebrazo(p, 1, d);
  d = brazo(p, 2, d); d = antebrazo(p, 3, d);
  d = muslo(p, 4, d); d = tibia(p, 5, d, uPie[0]);
  d = muslo(p, 6, d); d = tibia(p, 7, d, uPie[1]);
  d = cabeza(p, d);
  return d;
}
float mapa(vec3 p) { return min(figura(p), equipo(p)); }

vec3 normal(vec3 p) {
  const vec2 k = vec2(1.0, -1.0); const float e = 0.0006;
  return normalize(k.xyy * mapa(p + k.xyy * e) + k.yyx * mapa(p + k.yyx * e) + k.yxy * mapa(p + k.yxy * e) + k.xxx * mapa(p + k.xxx * e));
}

// Tramo [entrada, salida] del rayo dentro de la esfera que envuelve la escena (o vacío).
vec2 esfera(vec3 ro, vec3 rd) {
  vec3 oc = ro - uEsfera.xyz; float b = dot(oc, rd); float c = dot(oc, oc) - uEsfera.w * uEsfera.w;
  float h = b * b - c; if (h < 0.0) return vec2(1.0, -1.0);
  h = sqrt(h); return vec2(-b - h, -b + h);
}
float sombra(vec3 ro, vec3 rd, float k) {
  vec2 tr = esfera(ro, rd);
  if (tr.y < 0.0 || tr.x > tr.y) return 1.0;
  float res = 1.0, t = max(0.02, tr.x);
  for (int i = 0; i < 36; i++) {
    float h = mapa(ro + rd * t);
    res = min(res, k * h / t);
    t += clamp(h, 0.012, 0.15);
    if (res < 0.004 || t > tr.y) break;
  }
  return clamp(res, 0.0, 1.0);
}
float ao(vec3 p, vec3 n) {
  float o = 0.0, s = 1.0;
  for (int i = 1; i <= 5; i++) { float h = 0.012 + 0.04 * float(i); o += (h - mapa(p + n * h)) * s; s *= 0.75; }
  return clamp(1.0 - 1.6 * o, 0.0, 1.0);
}

vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }

void main() {
  vec2 pp = (2.0 * gl_FragCoord.xy - uRes) / uRes.y;
  vec3 ww = normalize(uObjetivo - uCam), uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0))), vv = cross(uu, ww);
  vec3 rd = normalize(pp.x * uu + pp.y * vv + 3.2 * ww);
  vec3 ro = uCam;
  vec3 L = normalize(vec3(0.55, 0.85, 0.6));

  bool hit = false;
  float t = 0.0;
  vec2 tr = esfera(ro, rd);
  if (tr.y > 0.0) {
    t = max(0.0, tr.x);
    for (int i = 0; i < 120; i++) {
      float d = mapa(ro + rd * t);
      if (d < 0.0004 * t) { hit = true; break; }
      t += d * 0.9;
      if (t > tr.y) break;
    }
  }
  float tSuelo = (uSuelo && rd.y < 0.0) ? -ro.y / rd.y : 1e9;
  if (hit && t < tSuelo) {
    vec3 p = ro + rd * t;
    vec3 n = normal(p);
    reg = true; for (int i = 0; i < 15; i++) gd[i] = 1e5; float df = figura(p); reg = false;
    bool esEquipo = equipo(p) < df;
    vec3 base = lin(vec3(0.38, 0.55, 0.96));
    for (int g = 0; g < 13; g++) {
      if ((uActivos & (1 << g)) != 0) base = mix(base, lin(vec3(0.97, 0.45, 0.2)), 1.0 - smoothstep(0.0, 0.012, gd[g]));
    }
    // Pantalón corto: pelvis y parte alta de los muslos.
    vec3 q = transpose(uTorso) * (p - uPelvis);
    bool corto = q.y < 0.085 && q.y > -0.2 && abs(q.x) < 0.2 && abs(q.z) < 0.15;
    for (int i = 4; i <= 6; i += 2) {
      vec3 a = uA[i], b = uB[i]; float h = dot(p - a, b - a) / dot(b - a, b - a);
      if (h > -0.3 && h < 0.32 && length(p - a - (b - a) * clamp(h, 0.0, 1.0)) < 0.14) corto = true;
    }
    if (corto) base = lin(vec3(0.1, 0.11, 0.17));
    base = mix(base, vec3(0.92), 1.0 - smoothstep(0.0, 0.004, gd[13]));
    if (esEquipo) base = lin(vec3(0.16, 0.17, 0.2));
    float occ = ao(p, n);
    float sh = sombra(p + n * 0.003, L, 9.0);
    float dif = clamp((dot(n, L) + 0.3) / 1.3, 0.0, 1.0) * mix(0.35, 1.0, sh);
    float fill = clamp(dot(n, normalize(vec3(-0.7, 0.2, 0.5))) * 0.5 + 0.5, 0.0, 1.0);
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
    float sky = 0.5 + 0.5 * n.y;
    vec3 hv = normalize(L - rd);
    float spe = pow(max(dot(n, hv), 0.0), 28.0) * sh;
    vec3 col = base * (1.45 * dif + 0.28 * fill + 0.42 * sky * occ) * mix(0.55, 1.0, occ);
    col += vec3(0.9, 0.95, 1.0) * rim * 0.35 * occ;
    col += spe * 0.12;
    color = vec4(pow(aces(col * 0.95), vec3(1.0 / 2.2)), 1.0);
  } else if (tSuelo < 1e8) {
    // Suelo transparente: solo la sombra, sobre el fondo de la tarjeta.
    vec3 p = ro + rd * tSuelo;
    float lejos = smoothstep(0.5, 1.4, length(p.xz - uObjetivo.xz));
    float a = 0.0;
    if (lejos < 1.0) {
      float sh = sombra(p + vec3(0.0, 0.002, 0.0), L, 6.0);
      float occ = ao(p, vec3(0.0, 1.0, 0.0));
      a = (1.0 - mix(0.78, 1.0, sh) * mix(0.6, 1.0, occ)) * (1.0 - lejos);
    }
    color = vec4(0.0, 0.0, 0.0, a * 0.9);
  } else {
    color = vec4(0.0);
  }
}`;
