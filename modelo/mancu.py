# Mancu modelado en Blender (bpy). Uso:
#   python mancu.py <carpeta de salida> [--render]
# Genera:
#   mancu.blend  escena de Blender con la malla, el esqueleto (armature) y los pesos
#   mancu.glb    lo mismo en glTF, para abrirlo en cualquier visor
#   mancu.bin    malla compacta que usa la app (src/screens/entreno/demostracion/malla3d.ts)
#   vista-*.png  renders de comprobación con Cycles (con --render)
#
# Ejes de la app: x a la derecha de Mancu (vista desde delante), y arriba, z hacia delante, en
# metros. Blender usa z arriba: (x, y, z) de la app → (x, -z, y) en Blender.
#
# Anatomía humana con proporciones de adulto: cada músculo es un huso (una cadena de elipsoides
# a lo largo de una curva) entre su origen y su inserción; manos con dedos, pies con arco y
# dedos, cara con cráneo, mandíbula, nariz y orejas. Las piezas se funden con un remallado por
# vóxeles (como arcilla), se tallan las cuencas de los ojos, se suaviza un poco y se reduce.
# Los ojos son la mancuerna del icono, blancos y sin pupilas; sin boca.

import bpy  # noqa: I001 (bpy primero: carga bmesh y mathutils)
import bmesh
import json
import math
import os
import struct
import sys
import time
from pathlib import Path

import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

SALIDA = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
SALIDA.mkdir(parents=True, exist_ok=True)
RENDER = '--render' in sys.argv

V = lambda x, y, z: Vector((x, y, z))
T0 = time.time()


def paso(*cosas):
    print(f'[{time.time() - T0:6.1f} s]', *cosas, flush=True)

# ---------------------------------------------------------------- esqueleto en reposo (postura A)
# Mismos largos que src/screens/entreno/demostracion/mancu3d.ts (LARGO, HOMBRO, CADERA, MANO).
LARGO = dict(brazo=0.29, antebrazo=0.27, muslo=36 * 0.0112, tibia=35 * 0.0112, tronco=0.54)
PELVIS = V(0, 0.93, 0)
ARRIBA = V(0, 1, 0)
ADELANTE = V(0, 0, 1)
CUELLO = PELVIS + ARRIBA * LARGO['tronco']
CABEZA = CUELLO + ARRIBA * 0.14

J = {'pelvis': PELVIS, 'cuello': CUELLO, 'cabeza': CABEZA}
for lado, k in (('D', 1), ('I', -1)):
    hombro = CUELLO + V(k * 0.19, -0.055, 0)
    brazo = V(k * 0.36, -0.933, 0.0).normalized()
    codo = hombro + brazo * LARGO['brazo']
    mano = codo + brazo * LARGO['antebrazo']
    cadera = PELVIS + V(k * 0.095, -0.02, 0)
    pierna = V(k * 0.035, -1, 0).normalized()
    rodilla = cadera + pierna * LARGO['muslo']
    tobillo = rodilla + pierna * LARGO['tibia']
    J.update({f'hombro{lado}': hombro, f'codo{lado}': codo, f'mano{lado}': mano,
              f'cadera{lado}': cadera, f'rodilla{lado}': rodilla, f'tobillo{lado}': tobillo})

# Huesos (orden = el de la app): nombre, origen, final, padre.
HUESOS = [('tronco', PELVIS, CUELLO, None), ('cabeza', CUELLO + ARRIBA * 0.03, CABEZA + ARRIBA * 0.12, 'tronco')]
for lado in 'DI':
    HUESOS += [(f'brazo{lado}', J[f'hombro{lado}'], J[f'codo{lado}'], 'tronco'),
               (f'antebrazo{lado}', J[f'codo{lado}'], J[f'mano{lado}'], f'brazo{lado}')]
for lado in 'DI':
    HUESOS += [(f'muslo{lado}', J[f'cadera{lado}'], J[f'rodilla{lado}'], 'tronco'),
               (f'tibia{lado}', J[f'rodilla{lado}'], J[f'tobillo{lado}'], f'muslo{lado}'),
               (f'pie{lado}', J[f'tobillo{lado}'], J[f'tobillo{lado}'] + V(0, -0.05, 0.16), f'tibia{lado}')]
INDICE = {h[0]: i for i, h in enumerate(HUESOS)}

# Músculos (bit del shader de la app, mancu3d.ts → GRUPOS).
GRUPO = dict(pecho=0, espalda=1, hombro=2, biceps=3, triceps=4, antebrazo=5, core=6,
             gluteo=7, cuadriceps=8, femoral=9, aductores=10, gemelo=11, tibial=12)

# ---------------------------------------------------------------- piezas: elipsoides
# Todo el cuerpo son elipsoides: centro, ejes (filas), radios, hueso dueño y músculo.
ELIP = []


def elipsoide(c, ejes, r, hueso, grupo=None):
    ejes = [Vector(e).normalized() for e in ejes]
    ELIP.append((Vector(c), ejes, Vector(r), INDICE[hueso], GRUPO[grupo] if grupo else 255))


class Marco:
    """Marco local: origen y ejes (x, y, z). `p((x, y, z))` pasa de local a mundo."""

    def __init__(self, o, x, y, z):
        self.o, self.x, self.y, self.z = Vector(o), Vector(x).normalized(), Vector(y).normalized(), Vector(z).normalized()

    def p(self, l):
        return self.o + self.x * l[0] + self.y * l[1] + self.z * l[2]

    def d(self, l):
        return (self.x * l[0] + self.y * l[1] + self.z * l[2]).normalized()


def catmull(puntos, n):
    """n puntos a lo largo de la curva que pasa por `puntos`."""
    pts = [puntos[0]] + list(puntos) + [puntos[-1]]
    salida = []
    tramos = len(puntos) - 1
    for i in range(n):
        u = i / (n - 1) * tramos
        s = min(int(u), tramos - 1)
        t = u - s
        p0, p1, p2, p3 = pts[s], pts[s + 1], pts[s + 2], pts[s + 3]
        t2, t3 = t * t, t * t * t
        salida.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    return salida


def huso(puntos, radios, hueso, grupo=None, lado=None, paso=0.006):
    """
    Músculo o hueso como tubo suave: pasa por `puntos` (mundo) y su sección es una elipse de
    radios (ancho, fondo) que se interpolan entre los `radios` dados (uno por punto). El ancho
    va en la dirección `lado` (perpendicular a la curva).
    """
    largo = sum((puntos[i + 1] - puntos[i]).length for i in range(len(puntos) - 1))
    n = max(3, int(largo / paso) + 1)
    pts = catmull(puntos, n)
    for i, c in enumerate(pts):
        u = i / (n - 1) * (len(radios) - 1)
        s = min(int(u), len(radios) - 2)
        t = u - s
        t = t * t * (3 - 2 * t)
        rx = radios[s][0] + (radios[s + 1][0] - radios[s][0]) * t
        rz = radios[s][1] + (radios[s + 1][1] - radios[s][1]) * t
        tan = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        ref = Vector(lado) if lado is not None else (V(1, 0, 0) if abs(tan.x) < 0.9 else V(0, 1, 0))
        ex = (ref - tan * ref.dot(tan)).normalized()
        ez = tan.cross(ex)
        ry = max(paso * 1.6, min(rx, rz) * 0.9)
        elipsoide(c, [ex, tan, ez], (rx, ry, rz), hueso, grupo)


# ---------------------------------------------------------------- tronco
# Marco del tronco: x a la derecha, y arriba, z delante; origen en la pelvis (altura de caderas).
T = Marco(PELVIS, V(1, 0, 0), ARRIBA, ADELANTE)
tp = T.p
TE = [T.x, T.y, T.z]
elipsoide(tp((0, 0.37, -0.005)), TE, (0.13, 0.15, 0.1), 'tronco')          # caja torácica
elipsoide(tp((0, 0.455, -0.01)), TE, (0.15, 0.075, 0.092), 'tronco')        # parte alta del pecho
elipsoide(tp((0, 0.22, 0.0)), TE, (0.115, 0.12, 0.085), 'tronco')           # abdomen
elipsoide(tp((0, 0.07, -0.012)), TE, (0.14, 0.095, 0.098), 'tronco')        # pelvis
for k in (1, -1):
    X = lambda x, y, z: tp((k * x, y, z))
    elipsoide(X(0.15, -0.02, 0.0), TE, (0.04, 0.065, 0.06), 'tronco')       # trocánter
    # Glúteo mayor y medio.
    elipsoide(X(0.07, 0.0, -0.07), TE, (0.08, 0.1, 0.07), 'tronco', 'gluteo')
    elipsoide(X(0.115, 0.075, -0.045), TE, (0.05, 0.05, 0.05), 'tronco', 'gluteo')
    # Pectoral: abanico del esternón al húmero, borde inferior marcado.
    huso([X(0.02, 0.45, 0.085), X(0.075, 0.42, 0.098), X(0.13, 0.44, 0.08), X(0.175, 0.465, 0.045)],
         [(0.05, 0.028), (0.06, 0.034), (0.045, 0.03), (0.022, 0.02)], 'tronco', 'pecho', lado=T.y)
    huso([X(0.025, 0.39, 0.088), X(0.08, 0.375, 0.095), X(0.13, 0.405, 0.075)],
         [(0.02, 0.022), (0.03, 0.03), (0.02, 0.02)], 'tronco', 'pecho', lado=T.y)
    # Clavícula.
    huso([X(0.025, 0.515, 0.06), X(0.09, 0.52, 0.055), X(0.165, 0.525, 0.015)], [(0.012, 0.011)] * 3, 'tronco')
    # Abdominales: tres filas y la parte baja, separadas por la línea alba.
    for i in range(3):
        elipsoide(X(0.03, 0.305 - i * 0.057, 0.088 - i * 0.003), TE, (0.027, 0.026, 0.016), 'tronco', 'core')
    huso([X(0.03, 0.15, 0.082), X(0.026, 0.09, 0.075), X(0.016, 0.05, 0.065)], [(0.026, 0.016), (0.022, 0.015), (0.014, 0.012)], 'tronco', 'core')
    # Oblicuos y serrato.
    huso([X(0.118, 0.31, 0.03), X(0.125, 0.22, 0.035), X(0.12, 0.14, 0.03)], [(0.03, 0.04), (0.034, 0.045), (0.03, 0.04)], 'tronco', 'core', lado=T.x)
    for i in range(3):
        elipsoide(X(0.122, 0.36 - i * 0.035, 0.06), TE, (0.016, 0.013, 0.02), 'tronco', 'core')
    # Dorsal ancho: la V de la espalda, de la axila a la cintura.
    huso([X(0.165, 0.43, -0.03), X(0.145, 0.33, -0.05), X(0.1, 0.22, -0.07), X(0.05, 0.15, -0.075)],
         [(0.03, 0.045), (0.035, 0.045), (0.025, 0.03), (0.012, 0.015)], 'tronco', 'espalda', lado=T.z)
    # Trapecio: de la nuca al hombro y hacia la mitad de la espalda.
    huso([X(0.025, 0.62, -0.035), X(0.08, 0.56, -0.04), X(0.16, 0.51, -0.025)], [(0.025, 0.03), (0.03, 0.035), (0.02, 0.022)], 'tronco', 'espalda', lado=T.z)
    elipsoide(X(0.055, 0.44, -0.088), TE, (0.07, 0.07, 0.024), 'tronco', 'espalda')
    # Infraespinoso y redondo (omóplato).
    elipsoide(X(0.1, 0.41, -0.083), TE, (0.052, 0.045, 0.024), 'tronco', 'espalda')
    # Erectores de la columna.
    huso([X(0.03, 0.05, -0.09), X(0.032, 0.2, -0.095), X(0.028, 0.36, -0.1)], [(0.022, 0.018), (0.025, 0.02), (0.018, 0.014)], 'tronco', 'espalda')

# ---------------------------------------------------------------- cuello y cabeza
C = Marco(CABEZA, V(1, 0, 0), ARRIBA, ADELANTE)
cp = C.p
CE = [C.x, C.y, C.z]
huso([tp((0, 0.5, -0.01)), CUELLO + V(0, 0.04, 0), cp((0, -0.065, -0.015))], [(0.055, 0.05), (0.052, 0.05), (0.05, 0.048)], 'tronco')
for k in (1, -1):
    # Esternocleidomastoideo: de detrás de la oreja al esternón.
    huso([cp((k * 0.055, -0.045, -0.02)), CUELLO + V(k * 0.035, 0.03, 0.04), tp((k * 0.018, 0.505, 0.075))], [(0.014, 0.013)] * 3, 'tronco')
elipsoide(cp((0, 0.025, -0.012)), CE, (0.074, 0.093, 0.097), 'cabeza')       # cráneo
elipsoide(cp((0, -0.025, 0.035)), CE, (0.06, 0.06, 0.062), 'cabeza')         # cara
elipsoide(cp((0, -0.06, 0.07)), CE, (0.032, 0.026, 0.022), 'cabeza')         # morro (sin boca)
elipsoide(cp((0, -0.098, 0.074)), CE, (0.022, 0.017, 0.016), 'cabeza')       # barbilla
for k in (1, -1):
    huso([cp((k * 0.058, -0.005, -0.015)), cp((k * 0.054, -0.065, 0.0)), cp((k * 0.032, -0.093, 0.05)), cp((0, -0.1, 0.072))],
         [(0.016, 0.016), (0.018, 0.018), (0.016, 0.016), (0.015, 0.015)], 'cabeza')       # mandíbula
    elipsoide(cp((k * 0.047, -0.012, 0.06)), CE, (0.022, 0.016, 0.024), 'cabeza')   # pómulo
    huso([cp((k * 0.055, 0.033, 0.07)), cp((k * 0.03, 0.04, 0.088)), cp((0, 0.038, 0.094))], [(0.012, 0.011)] * 3, 'cabeza')  # ceja
    elipsoide(cp((k * 0.076, -0.003, -0.012)), CE, (0.009, 0.03, 0.019), 'cabeza')   # oreja
    elipsoide(cp((k * 0.012, -0.034, 0.104)), CE, (0.009, 0.008, 0.009), 'cabeza')   # aleta de la nariz
huso([cp((0, 0.028, 0.094)), cp((0, 0.0, 0.103)), cp((0, -0.026, 0.115))], [(0.008, 0.008), (0.009, 0.01), (0.012, 0.012)], 'cabeza')  # nariz
elipsoide(cp((0, -0.03, 0.112)), CE, (0.015, 0.012, 0.013), 'cabeza')           # punta de la nariz

# ---------------------------------------------------------------- extremidades
for lado, k in (('D', 1), ('I', -1)):
    fuera = V(k, 0, 0)

    def marco(a, b, flexion):
        u = (b - a).normalized()
        v = (flexion - u * flexion.dot(u)).normalized()
        w = u.cross(v)
        if w.dot(fuera) < 0:
            w = -w
        return Marco(a, w, u, v)

    # Brazo (x fuera, y hacia el codo, z delante).
    hombro, codo = J[f'hombro{lado}'], J[f'codo{lado}']
    B = marco(hombro, codo, ADELANTE)
    BE = [B.x, B.y, B.z]
    Lb = (codo - hombro).length
    b = f'brazo{lado}'
    huso([B.p((0, -0.01, 0)), B.p((0, Lb, 0))], [(0.032, 0.032), (0.026, 0.026)], b)                       # húmero
    elipsoide(B.p((0.012, 0.0, 0)), BE, (0.052, 0.045, 0.052), b, 'hombro')                              # deltoides
    huso([B.p((0.0, -0.01, 0.04)), B.p((0.012, 0.07, 0.036)), B.p((0.012, 0.13, 0.012))], [(0.03, 0.028), (0.034, 0.03), (0.012, 0.012)], b, 'hombro', lado=B.x)
    huso([B.p((0.03, -0.015, 0.0)), B.p((0.04, 0.06, 0.0)), B.p((0.018, 0.14, 0.0))], [(0.03, 0.034), (0.036, 0.04), (0.012, 0.014)], b, 'hombro', lado=B.z)
    huso([B.p((0.0, -0.01, -0.04)), B.p((0.012, 0.07, -0.036)), B.p((0.012, 0.13, -0.012))], [(0.03, 0.028), (0.034, 0.03), (0.012, 0.012)], b, 'hombro', lado=B.x)
    huso([B.p((0.0, 0.1, 0.024)), B.p((0.0, 0.18, 0.034)), B.p((0.0, 0.25, 0.026)), B.p((0.0, Lb + 0.01, 0.015))],
         [(0.022, 0.02), (0.03, 0.03), (0.026, 0.024), (0.012, 0.01)], b, 'biceps', lado=B.x)
    elipsoide(B.p((0.022, 0.2, 0.008)), BE, (0.02, 0.06, 0.022), b, 'biceps')                             # braquial
    huso([B.p((-0.008, 0.05, -0.03)), B.p((0.0, 0.15, -0.036)), B.p((0.0, 0.25, -0.03)), B.p((0.0, Lb - 0.01, -0.02))],
         [(0.026, 0.024), (0.032, 0.03), (0.026, 0.024), (0.014, 0.012)], b, 'triceps', lado=B.x)
    elipsoide(B.p((0.026, 0.13, -0.018)), BE, (0.022, 0.07, 0.022), b, 'triceps')
    elipsoide(B.p((0.0, Lb + 0.004, -0.026)), BE, (0.016, 0.02, 0.014), b)                                # olécranon
    for e in (1, -1):
        elipsoide(B.p((e * 0.024, Lb - 0.004, 0.0)), BE, (0.014, 0.016, 0.016), b)                        # epicóndilos

    # Antebrazo y mano (x fuera, y hacia la muñeca, z delante; la palma mira hacia el cuerpo).
    mano = J[f'mano{lado}']
    muneca = codo + (mano - codo).normalized() * (LARGO['antebrazo'] - 0.05)
    A = marco(codo, muneca, ADELANTE)
    AE = [A.x, A.y, A.z]
    La = (muneca - codo).length
    a = f'antebrazo{lado}'
    huso([A.p((0, 0, 0)), A.p((0, La * 0.5, 0)), A.p((0, La, 0))], [(0.026, 0.024), (0.02, 0.02), (0.017, 0.026)], a)
    huso([A.p((0.024, -0.04, 0.012)), A.p((0.026, 0.04, 0.02)), A.p((0.018, 0.13, 0.018)), A.p((0.01, La, 0.012))],
         [(0.018, 0.016), (0.026, 0.024), (0.016, 0.016), (0.008, 0.008)], a, 'antebrazo', lado=A.x)    # braquiorradial
    elipsoide(A.p((-0.014, 0.07, 0.012)), AE, (0.026, 0.075, 0.024), a, 'antebrazo')                     # flexores
    elipsoide(A.p((0.012, 0.07, -0.016)), AE, (0.024, 0.075, 0.022), a, 'antebrazo')                     # extensores
    # Palma y eminencia del pulgar.
    elipsoide(A.p((0.0, La + 0.046, 0.0)), AE, (0.015, 0.046, 0.039), a)
    elipsoide(A.p((-0.007, La + 0.03, 0.028)), AE, (0.014, 0.026, 0.016), a)
    # Dedos algo curvados hacia la palma (índice delante, meñique detrás).
    for dz, largo_dedo, grosor in ((0.027, 0.076, 0.0092), (0.009, 0.084, 0.0095), (-0.009, 0.079, 0.0091), (-0.026, 0.064, 0.0083)):
        puntos = [A.p((0.0, La + 0.088 - abs(dz) * 0.25, dz))]
        ang = 0.0
        for frac in (0.46, 0.3, 0.24):
            ang += 0.42
            puntos.append(puntos[-1] + A.d((-math.sin(ang), math.cos(ang), 0)) * largo_dedo * frac)
        huso(puntos, [(grosor * 0.92, grosor), (grosor * 0.85, grosor * 0.92), (grosor * 0.78, grosor * 0.84), (grosor * 0.72, grosor * 0.75)], a, lado=A.z, paso=0.004)
    pulgar = [A.p((-0.006, La + 0.025, 0.03))]
    for paso_p, d in ((0.034, (-0.3, 0.55, 0.78)), (0.03, (-0.55, 0.6, 0.55)), (0.024, (-0.75, 0.55, 0.3))):
        pulgar.append(pulgar[-1] + A.d(d) * paso_p)
    huso(pulgar, [(0.012, 0.013), (0.011, 0.011), (0.0095, 0.0095), (0.0085, 0.0085)], a, paso=0.004)

    # Muslo (x fuera, y hacia la rodilla, z atrás).
    cadera, rodilla = J[f'cadera{lado}'], J[f'rodilla{lado}']
    M = marco(cadera, rodilla, -ADELANTE)
    ME = [M.x, M.y, M.z]
    Lm = (rodilla - cadera).length
    m = f'muslo{lado}'
    huso([M.p((0, 0, 0)), M.p((0, Lm, 0))], [(0.05, 0.05), (0.04, 0.038)], m)                              # fémur
    huso([M.p((0.0, 0.04, -0.052)), M.p((0.0, 0.17, -0.062)), M.p((0.0, 0.3, -0.05)), M.p((0.0, Lm - 0.03, -0.04))],
         [(0.03, 0.028), (0.038, 0.035), (0.032, 0.03), (0.018, 0.014)], m, 'cuadriceps', lado=M.x)      # recto femoral
    huso([M.p((0.045, 0.05, -0.01)), M.p((0.055, 0.18, -0.02)), M.p((0.042, 0.31, -0.03)), M.p((0.025, Lm - 0.02, -0.035))],
         [(0.03, 0.04), (0.038, 0.048), (0.032, 0.04), (0.016, 0.018)], m, 'cuadriceps', lado=M.z)       # vasto externo
    elipsoide(M.p((-0.036, Lm - 0.07, -0.036)), ME, (0.034, 0.06, 0.034), m, 'cuadriceps')               # vasto interno (lágrima)
    huso([M.p((0.04, -0.02, -0.06)), M.p((0.0, 0.18, -0.055)), M.p((-0.05, Lm - 0.03, 0.0))], [(0.012, 0.01)] * 3, m, 'cuadriceps')  # sartorio
    huso([M.p((0.0, 0.05, 0.05)), M.p((0.0, 0.18, 0.055)), M.p((0.0, 0.31, 0.045))], [(0.045, 0.035), (0.05, 0.04), (0.035, 0.03)], m, 'femoral', lado=M.x)
    for e in (1, -1):
        huso([M.p((e * 0.01, 0.3, 0.045)), M.p((e * 0.032, Lm + 0.02, 0.035))], [(0.016, 0.016), (0.01, 0.01)], m, 'femoral')
    elipsoide(M.p((-0.048, 0.12, 0.0)), ME, (0.042, 0.12, 0.05), m, 'aductores')
    elipsoide(M.p((0.0, Lm - 0.002, -0.046)), ME, (0.024, 0.026, 0.013), m)                               # rótula
    elipsoide(M.p((0.0, Lm, 0.0)), ME, (0.048, 0.04, 0.044), m)                                           # cóndilos

    # Tibia (x fuera, y hacia el tobillo, z atrás).
    tobillo = J[f'tobillo{lado}']
    Tb = marco(rodilla, tobillo, -ADELANTE)
    TbE = [Tb.x, Tb.y, Tb.z]
    Lt = (tobillo - rodilla).length
    t = f'tibia{lado}'
    huso([Tb.p((0, 0, 0)), Tb.p((0, Lt * 0.6, 0)), Tb.p((0, Lt, 0))], [(0.034, 0.03), (0.022, 0.02), (0.022, 0.018)], t)
    huso([Tb.p((0.0, 0.03, -0.03)), Tb.p((0.004, Lt * 0.5, -0.024)), Tb.p((0.0, Lt - 0.03, -0.018))], [(0.014, 0.01)] * 3, t)  # cresta
    huso([Tb.p((-0.022, 0.03, 0.03)), Tb.p((-0.026, 0.11, 0.045)), Tb.p((-0.012, 0.2, 0.03))], [(0.026, 0.026), (0.032, 0.036), (0.012, 0.012)], t, 'gemelo', lado=Tb.x)
    huso([Tb.p((0.022, 0.03, 0.028)), Tb.p((0.024, 0.1, 0.04)), Tb.p((0.012, 0.18, 0.028))], [(0.022, 0.024), (0.028, 0.032), (0.01, 0.01)], t, 'gemelo', lado=Tb.x)
    elipsoide(Tb.p((0.0, 0.2, 0.022)), TbE, (0.038, 0.1, 0.026), t, 'gemelo')                            # sóleo
    huso([Tb.p((0.0, 0.23, 0.028)), Tb.p((0.0, Lt + 0.015, 0.03))], [(0.012, 0.009), (0.01, 0.008)], t)   # tendón de Aquiles
    huso([Tb.p((0.022, 0.04, -0.022)), Tb.p((0.024, 0.15, -0.024)), Tb.p((0.01, Lt - 0.03, -0.02))], [(0.016, 0.014), (0.019, 0.017), (0.008, 0.008)], t, 'tibial', lado=Tb.x)
    for e in (1, -1):
        elipsoide(Tb.p((e * 0.026, Lt + 0.004, 0.0)), TbE, (0.013, 0.016, 0.015), t)                      # maléolos

    # Pie (x fuera, y arriba, z hacia la punta; origen en el tobillo).
    P = Marco(tobillo, fuera, ARRIBA, ADELANTE)
    PE = [P.x, P.y, P.z]
    p = f'pie{lado}'
    elipsoide(P.p((0, -0.055, -0.035)), PE, (0.03, 0.03, 0.035), p)                                      # talón
    huso([P.p((0.0, -0.06, -0.03)), P.p((0.004, -0.062, 0.06)), P.p((0.0, -0.068, 0.12))], [(0.031, 0.022), (0.038, 0.017), (0.045, 0.014)], p, lado=P.x)
    huso([P.p((0.0, -0.02, 0.0)), P.p((-0.004, -0.04, 0.07)), P.p((-0.008, -0.062, 0.125))], [(0.026, 0.024), (0.03, 0.017), (0.035, 0.012)], p, lado=P.x)  # empeine
    elipsoide(P.p((-0.016, -0.064, 0.09)), PE, (0.018, 0.016, 0.04), p)                                  # arco interno
    for dx, dz, r in ((-0.022, 0.175, 0.012), (-0.002, 0.168, 0.0085), (0.013, 0.162, 0.008), (0.026, 0.153, 0.0075), (0.037, 0.142, 0.007)):
        huso([P.p((dx * 0.9, -0.068, dz - 0.03)), P.p((dx, -0.072, dz))], [(r, r * 0.85), (r * 0.9, r * 0.8)], p, lado=P.x, paso=0.004)

# Cuencas de los ojos (se tallan) y ombligo.
HUECOS = [(cp((k * 0.032, 0.006, 0.09)), (0.021, 0.016, 0.016)) for k in (1, -1)] + [(tp((0, 0.165, 0.092)), (0.006, 0.007, 0.008))]

# ---------------------------------------------------------------- distancias (numpy)
EC = np.array([list(e[0]) for e in ELIP])
EA = np.array([[list(a) for a in e[1]] for e in ELIP])       # (M, 3 ejes, 3)
ER = np.array([list(e[2]) for e in ELIP])
EH = np.array([e[3] for e in ELIP])
EG = np.array([e[4] for e in ELIP])


def distancias(P):
    """Distancia aproximada de cada punto (N, 3) a cada elipsoide (N, M), por trozos."""
    salida = []
    for i in range(0, len(P), 1000):
        q = P[i:i + 1000, None, :] - EC[None]
        l = np.einsum('nmj,mkj->nmk', q, EA)
        k0 = np.linalg.norm(l / ER[None], axis=2)
        k1 = np.linalg.norm(l / (ER[None] ** 2), axis=2)
        salida.append(k0 * (k0 - 1) / np.maximum(k1, 1e-9))
    return np.concatenate(salida)


# ---------------------------------------------------------------- Blender
def a_blender(v):
    return Vector((v[0], -v[2], v[1]))


def de_blender(v):
    return Vector((v[0], v[2], -v[1]))


bpy.ops.wm.read_factory_settings(use_empty=True)
escena = bpy.context.scene


def objeto(nombre, bm):
    me = bpy.data.meshes.new(nombre)
    for v in bm.verts:
        v.co = a_blender(v.co)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(nombre, me)
    escena.collection.objects.link(ob)
    return ob


def aplicar(ob, tipo, **props):
    mod = ob.modifiers.new(tipo.lower(), tipo)
    for k, v in props.items():
        setattr(mod, k, v)
    dg = bpy.context.evaluated_depsgraph_get()
    nueva = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    vieja = ob.data
    ob.data = nueva
    bpy.data.meshes.remove(vieja)


# Cuerpo: un campo de distancias en una rejilla (unión suave de los elipsoides, como arcilla;
# las cuencas de los ojos y el ombligo se restan) → superficie por marching cubes → suavizado
# → menos triángulos. Cada pieza solo se evalúa en su caja, así que es rápido.
PASO = float(os.environ.get('VOXEL', 0.0025))
FUNDIDO = 0.004  # radio de la unión suave entre piezas (más pequeño = surcos más marcados)


def d_elipsoide(q, ejes, r):
    l = q @ np.asarray(ejes, dtype=np.float32).T
    k0 = np.linalg.norm(l / r, axis=-1)
    k1 = np.linalg.norm(l / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def campo():
    alcance = np.array([max(e[2]) for e in ELIP])
    lo = (EC - alcance[:, None]).min(0) - 0.02
    hi = (EC + alcance[:, None]).max(0) + 0.02
    n = np.ceil((hi - lo) / PASO).astype(int) + 1
    F = np.full(n, 0.05, dtype=np.float32)

    def caja(c, rmax):
        i0 = np.maximum(np.floor((c - rmax - lo) / PASO).astype(int), 0)
        i1 = np.minimum(np.ceil((c + rmax - lo) / PASO).astype(int) + 1, n)
        ejes = [lo[d] + PASO * np.arange(i0[d], i1[d], dtype=np.float32) - c[d] for d in range(3)]
        q = np.stack(np.meshgrid(*ejes, indexing='ij'), axis=-1)
        return tuple(slice(i0[d], i1[d]) for d in range(3)), q

    for c, ejes, r, *_ in ELIP:
        c, r = np.array(c), np.array(r, dtype=np.float32)
        sl, q = caja(c, r.max() + FUNDIDO + 2 * PASO)
        F[sl] = smin(F[sl], d_elipsoide(q, ejes, r), FUNDIDO)
    for c, r in HUECOS:
        c, r = np.array(c), np.array(r, dtype=np.float32)
        sl, q = caja(c, r.max() + 0.004)
        hueco = d_elipsoide(q, np.eye(3), r)
        F[sl] = -smin(-F[sl], hueco, 0.003)  # resta suave
    return F, lo


paso('piezas:', len(ELIP))
F, origen = campo()
paso('campo:', F.shape)
from skimage.measure import marching_cubes  # noqa: E402

vs, caras_mc, _, _ = marching_cubes(F, 0.0, spacing=(PASO,) * 3, step_size=1)
del F
vs += origen
me = bpy.data.meshes.new('Mancu')
me.vertices.add(len(vs))
me.vertices.foreach_set('co', np.stack([vs[:, 0], -vs[:, 2], vs[:, 1]], 1).astype(np.float32).ravel())
me.loops.add(caras_mc.size)
me.loops.foreach_set('vertex_index', caras_mc.astype(np.int32).ravel())
me.polygons.add(len(caras_mc))
me.polygons.foreach_set('loop_start', np.arange(0, caras_mc.size, 3, dtype=np.int32))
me.update(calc_edges=True)
me.validate()
cuerpo = bpy.data.objects.new('Mancu', me)
escena.collection.objects.link(cuerpo)
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(me)
bm.free()
paso('superficie:', len(cuerpo.data.polygons))
aplicar(cuerpo, 'SMOOTH', factor=0.6, iterations=5)
aplicar(cuerpo, 'DECIMATE', ratio=min(1.0, 160000 / len(cuerpo.data.polygons)))

# Pantalón: copia de la piel del tronco y la parte alta de los muslos, con cortes limpios en la
# cintura y a media pierna, separada unos milímetros y con grosor (se ve el dobladillo).
paso('suavizado y reducido:', len(cuerpo.data.polygons))
CINTURA = PELVIS.y + 0.1
LARGO_PANTALON = 0.21
alta = cuerpo.data.copy()
pantalon = bpy.data.objects.new('Pantalon', alta)
escena.collection.objects.link(pantalon)
bm = bmesh.new()
bm.from_mesh(alta)
bm.verts.ensure_lookup_table()
co = np.array([list(de_blender(v.co)) for v in bm.verts])
A = np.array([list(h[1]) for h in HUESOS])
B = np.array([list(h[2]) for h in HUESOS])
t = np.clip(np.einsum('nmj,mj->nm', co[:, None] - A[None], B - A) / ((B - A) ** 2).sum(1), 0, 1)
dueno = np.argmin(np.linalg.norm(co[:, None] - (A + t[..., None] * (B - A)), axis=2), axis=1)  # hueso más cercano
quedan = {INDICE['tronco'], INDICE['musloD'], INDICE['musloI']}
bmesh.ops.delete(bm, geom=[v for v, d, c in zip(bm.verts, dueno, co) if d not in quedan or c[1] > CINTURA + 0.02], context='VERTS')
cortes = [(V(0, CINTURA, 0), ARRIBA)]
for lado in 'DI':
    a, b = J[f'cadera{lado}'], J[f'rodilla{lado}']
    eje = (b - a).normalized()
    cortes.append((a + eje * LARGO_PANTALON, eje))
for c, n in cortes:
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=a_blender(c), plane_no=a_blender(n), clear_outer=True)
bm.to_mesh(alta)
bm.free()
paso('pantalón: cortes')
aplicar(pantalon, 'SOLIDIFY', thickness=0.0035, offset=1.0, use_rim=True, use_even_offset=True)
for v in pantalon.data.vertices:
    v.co += v.normal * 0.002
aplicar(pantalon, 'SMOOTH', factor=0.5, iterations=3)

for ob, meta in ((cuerpo, 26000), (pantalon, 3600)):
    aplicar(ob, 'DECIMATE', ratio=min(1.0, meta / max(len(ob.data.polygons), 1)))
    aplicar(ob, 'TRIANGULATE')
    paso(ob.name, len(ob.data.vertices), 'vértices', len(ob.data.polygons), 'triángulos')

# Ojos: la mancuerna del icono (dos discos y la barra), blancos, sin pupilas.
bm = bmesh.new()
for k in (1, -1):
    g = bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=0.019, radius2=0.019, depth=0.012)
    giro = Vector((0, 0, 1)).rotation_difference(V(k * 0.18, 0, 1).normalized()).to_matrix()
    for v in g['verts']:
        v.co = cp((k * 0.032, 0.006, 0.085)) + giro @ v.co
g = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.0055, radius2=0.0055, depth=0.03)
rot = Vector((0, 0, 1)).rotation_difference(V(1, 0, 0)).to_matrix()
for v in g['verts']:
    v.co = cp((0, 0.008, 0.095)) + rot @ v.co
bmesh.ops.triangulate(bm, faces=bm.faces)
ojos = objeto('Ojos', bm)

# ---------------------------------------------------------------- pesos y músculos
PADRE = {h[0]: h[3] for h in HUESOS}
HIJOS = {}
for h in HUESOS:
    if h[3]:
        HIJOS.setdefault(h[3], []).append(h[0])
ZONA = {}  # hijo → (centro, eje, radio de la zona, media anchura de la transición)
for nombre, a, b, padre in HUESOS:
    if not padre:
        continue
    eje = (b - a).normalized()
    if nombre == 'cabeza':
        ZONA[nombre] = (CUELLO + ARRIBA * 0.05, ARRIBA, 0.14, 0.045)
    elif nombre.startswith('pie'):
        lado = nombre[-1]
        ZONA[nombre] = (J[f'tobillo{lado}'], (J[f'tobillo{lado}'] - J[f'rodilla{lado}']).normalized(), 0.09, 0.02)
    elif nombre.startswith('brazo'):
        ZONA[nombre] = (a, eje, 0.15, 0.055)
    elif nombre.startswith('muslo'):
        ZONA[nombre] = (a, eje, 0.17, 0.07)
    else:
        ZONA[nombre] = (a, eje, 0.1, 0.045)


def suave(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def pesos(p, dueno):
    """Hasta 4 huesos con peso para el punto p: su dueño y, cerca de una articulación, el vecino."""
    w = {dueno: 1.0}
    for hijo in [dueno] + HIJOS.get(dueno, []):
        if hijo not in ZONA:
            continue
        c, eje, radio, media = ZONA[hijo]
        if (p - c).length > radio:
            continue
        wh = suave(-media, media, (p - c).dot(eje))
        padre = PADRE[hijo]
        total = w.pop(hijo, 0) + w.pop(padre, 0)
        w[hijo] = total * wh
        w[padre] = total * (1 - wh)
    w = {k: v for k, v in w.items() if v > 0.01}
    s = sum(w.values())
    return sorted(((INDICE[k], v / s) for k, v in w.items()), key=lambda x: -x[1])[:4]


def bvh_de(obs):
    verts, polys = [], []
    for ob in obs:
        base = len(verts)
        verts += [v.co.copy() for v in ob.data.vertices]
        polys += [[base + i for i in poly.vertices] for poly in ob.data.polygons]
    return BVHTree.FromPolygons(verts, polys)


paso('ojos')
bvh = bvh_de([cuerpo, pantalon])
rng = np.random.default_rng(7)
DIRS = [Vector(d / np.linalg.norm(d)) for d in rng.normal(size=(48, 3))]


def oclusion(co, n):
    golpes, total = 0.0, 0.0
    for d in DIRS:
        c = d.dot(n)
        if c <= 0.05:
            continue
        total += c
        hit = bvh.ray_cast(co + n * 0.0015, d, 0.1)
        if hit[0] is not None:
            golpes += c * (1 - hit[3] / 0.1)
    return 1 - golpes / max(total, 1e-6)


# Esqueleto de Blender (para el .blend y el .glb).
arm_datos = bpy.data.armatures.new('Esqueleto')
esqueleto = bpy.data.objects.new('Esqueleto', arm_datos)
escena.collection.objects.link(esqueleto)
bpy.context.view_layer.objects.active = esqueleto
bpy.ops.object.mode_set(mode='EDIT')
for nombre, a, b, padre in HUESOS:
    eb = arm_datos.edit_bones.new(nombre)
    eb.head = a_blender(a)
    eb.tail = a_blender(b)
    if padre:
        eb.parent = arm_datos.edit_bones[padre]
bpy.ops.object.mode_set(mode='OBJECT')

MATERIAL = {'piel': 0, 'pantalon': 1, 'ojo': 2}
COLOR = {0: (0.38, 0.55, 0.96), 1: (0.1, 0.11, 0.17), 2: (0.94, 0.94, 0.94)}
datos = []  # por vértice: posición, normal, huesos y pesos, material, músculo, fuerza, oclusión
caras = []
for ob, mat in ((cuerpo, 'piel'), (pantalon, 'pantalon'), (ojos, 'ojo')):
    ob.data.shade_smooth()
    base = len(datos)
    grupos = {h[0]: ob.vertex_groups.new(name=h[0]) for h in HUESOS}
    P = np.array([list(de_blender(v.co)) for v in ob.data.vertices])
    if mat != 'ojo':
        D = distancias(P)
        duenos = EH[np.argmin(D, axis=1)]
        # Músculo: el más cercano entre los que tienen grupo; fuerza 1 dentro, 0 a 1,2 cm.
        Dm = np.where(EG[None] != 255, D, 1e9)
        im = np.argmin(Dm, axis=1)
        dm = Dm[np.arange(len(P)), im]
        fuerza = 1 - np.clip(dm / 0.012, 0, 1) ** 2
    for i, v in enumerate(ob.data.vertices):
        p = Vector(P[i])
        n = de_blender(v.normal)
        if mat == 'ojo':
            w, m, f, ao = [(INDICE['cabeza'], 1.0)], 255, 0, 1.0
        else:
            w = pesos(p, HUESOS[duenos[i]][0])
            m, f = (int(EG[im[i]]), int(round(fuerza[i] * 255))) if mat == 'piel' and fuerza[i] > 0 else (255, 0)
            ao = oclusion(v.co, v.normal)
        for hi, peso in w:
            grupos[HUESOS[hi][0]].add([v.index], peso, 'REPLACE')
        datos.append((p, n, w, MATERIAL[mat], m, f, ao))
    caras += [[base + i for i in poly.vertices] for poly in ob.data.polygons]
    paso('pesos y oclusión:', ob.name)
    capa = ob.data.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    for i in range(len(ob.data.vertices)):
        ao = datos[base + i][6]
        c = COLOR[MATERIAL[mat]]
        capa.data[i].color = (*(x * (0.6 + 0.4 * ao) for x in c), 1)
    mod = ob.modifiers.new('Esqueleto', 'ARMATURE')
    mod.object = esqueleto
    ob.parent = esqueleto
    m = bpy.data.materials.new(f'Mancu-{mat}')
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    attr = m.node_tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Color'
    m.node_tree.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = {'piel': 0.42, 'pantalon': 0.8, 'ojo': 0.25}[mat]
    if mat == 'piel':
        bsdf.inputs['Subsurface Weight'].default_value = 0.15
        bsdf.inputs['Subsurface Radius'].default_value = (0.4, 0.5, 1.0)
        bsdf.inputs['Subsurface Scale'].default_value = 0.01
    ob.data.materials.append(m)

paso('total', len(datos), 'vértices', len(caras), 'triángulos')
assert len(datos) < 65536

# ---------------------------------------------------------------- mancu.bin (para la app)
# Cabecera JSON y, por vértice, 24 bytes: posición (4 × int16, cuantizada a la caja), normal
# (4 × int8), 4 huesos (uint8), 4 pesos (uint8 /255) y material, músculo, fuerza y oclusión
# (uint8). Después los triángulos (3 × uint16).
Pt = np.array([list(d[0]) for d in datos])
lo, hi = Pt.min(0) - 1e-4, Pt.max(0) + 1e-4
cabecera = json.dumps({
    'vertices': len(datos), 'triangulos': len(caras), 'min': lo.round(5).tolist(), 'max': hi.round(5).tolist(),
    'huesos': [h[0] for h in HUESOS],
    'reposo': {k: [round(x, 5) for x in v] for k, v in J.items()},
}, separators=(',', ':')).encode()
cabecera += b' ' * (-len(cabecera) % 4)
q = np.round((Pt - lo) / (hi - lo) * 65535 - 32768).astype(np.int16)
binario = bytearray()
for i, d in enumerate(datos):
    n = d[1].normalized()
    js = [x[0] for x in d[2]] + [0] * (4 - len(d[2]))
    ws = [round(x[1] * 255) for x in d[2]] + [0] * (4 - len(d[2]))
    ws[0] += 255 - sum(ws)
    binario += struct.pack('<4h', *q[i].tolist(), 0)
    binario += struct.pack('<4b', *[max(-127, min(127, round(c * 127))) for c in n], 0)
    binario += bytes(js) + bytes(ws)
    binario += bytes([d[3], d[4], d[5], max(0, min(255, round(d[6] * 255)))])
for c in caras:
    binario += struct.pack('<3H', *c)
binario += b'\0' * (-len(binario) % 4)
(SALIDA / 'mancu.bin').write_bytes(b'MNC1' + struct.pack('<I', len(cabecera)) + cabecera + bytes(binario))
paso('mancu.bin', (SALIDA / 'mancu.bin').stat().st_size, 'bytes')

bpy.ops.wm.save_as_mainfile(filepath=str((SALIDA / 'mancu.blend').resolve()))
bpy.ops.export_scene.gltf(filepath=str((SALIDA / 'mancu.glb').resolve()), export_format='GLB', export_skins=True, export_animations=False)

# ---------------------------------------------------------------- renders de comprobación
if RENDER:
    escena.render.engine = 'CYCLES'
    escena.cycles.samples = 64
    escena.cycles.use_denoising = True
    escena.render.resolution_x, escena.render.resolution_y = 600, 800
    escena.render.film_transparent = True
    escena.view_settings.view_transform = 'Standard'
    mundo = bpy.data.worlds.new('Estudio')
    mundo.use_nodes = True
    mundo.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
    mundo.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.3
    escena.world = mundo
    suelo = bpy.data.objects.new('Suelo', bpy.data.meshes.new('Suelo'))
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=6)
    bm.to_mesh(suelo.data)
    bm.free()
    escena.collection.objects.link(suelo)
    suelo.is_shadow_catcher = True
    for nombre, energia, tam, pos in (('Clave', 110, 2.2, V(1.6, 2.6, 2.0)), ('Relleno', 35, 3, V(-2.4, 1.4, 1.6)), ('Contraluz', 90, 1.5, V(-0.8, 2.3, -2.4))):
        l = bpy.data.objects.new(nombre, bpy.data.lights.new(nombre, 'AREA'))
        l.data.energy = energia
        l.data.size = tam
        l.location = a_blender(pos)
        l.rotation_euler = (a_blender(V(0, 1.0, 0)) - l.location).to_track_quat('-Z', 'Y').to_euler()
        escena.collection.objects.link(l)
    cam = bpy.data.objects.new('Camara', bpy.data.cameras.new('Camara'))
    cam.data.lens = 60
    escena.collection.objects.link(cam)
    escena.camera = cam
    for nombre, giro, alto, dist, objetivo in (('frente', 25, 0.2, 4.0, 0.92), ('lado', 90, 0.2, 4.0, 0.92), ('espalda', 200, 0.2, 4.0, 0.92),
                                               ('cara', 20, 0.02, 0.8, 1.6), ('mano', 60, 0.0, 0.7, 0.85)):
        a = math.radians(giro)
        foco = V(0.42 if nombre == 'mano' else 0, objetivo, 0)
        pos = foco + V(math.sin(a) * dist, alto, math.cos(a) * dist)
        cam.location = a_blender(pos)
        cam.rotation_euler = (a_blender(foco) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        escena.render.filepath = str((SALIDA / f'vista-{nombre}.png').resolve())
        bpy.ops.render.render(write_still=True)
