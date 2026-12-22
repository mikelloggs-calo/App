# Mancu modelado en Blender (bpy). Uso:
#   python mancu.py <carpeta de salida> [--render] [--vistas=frente,cara]
# Genera:
#   mancu.blend  escena de Blender con la malla, el esqueleto (armature) y los pesos
#   mancu.glb    lo mismo en glTF, para abrirlo en cualquier visor
#   mancu.bin    malla compacta que usa la app (src/screens/entreno/demostracion/malla3d.ts)
#   vista-*.png  renders de comprobación con Cycles (con --render)
#
# El cuerpo parte de la malla base de MakeHuman (CC0, makehumancommunity/makehuman): topología
# humana real, con sus objetivos de forma (hombre joven, musculado y fibroso) y los pesos de su
# esqueleto por defecto, agrupados en los 12 huesos que mueve la app. Encima, lo propio de Mancu:
# piel azul lisa, sin boca, ojos blancos sin pupilas (la mancuerna del icono), pantalón corto y
# las zonas de cada músculo para iluminarlas en los ejercicios. La forma es fija: no cambia nunca.
#
# Los archivos de MakeHuman se descargan la primera vez (git, solo las carpetas necesarias) en
# modelo/.makehuman, fijados a un commit.
#
# Ejes de la app: x hacia la izquierda anatómica de Mancu ("D" en la app), y arriba, z hacia
# delante, en metros (los de MakeHuman, que está en decímetros). Blender usa z arriba:
# (x, y, z) de la app → (x, -z, y) en Blender.

import bpy  # noqa: I001 (bpy primero: carga bmesh y mathutils)
import bmesh
import json
import math
import struct
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

SALIDA = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
SALIDA.mkdir(parents=True, exist_ok=True)
RENDER = '--render' in sys.argv
T0 = time.time()


def paso(*cosas):
    print(f'[{time.time() - T0:6.1f} s]', *cosas, flush=True)


# ---------------------------------------------------------------- MakeHuman (CC0)
MH_REPO = 'https://github.com/makehumancommunity/makehuman.git'
MH_COMMIT = 'a8bc2d54ff0ac92e78ff71431b1023eda42bf482'
MH_CARPETAS = ['makehuman/data/3dobjs', 'makehuman/data/rigs'] + [
    f'makehuman/data/targets/{c}' for c in ('macrodetails', 'torso', 'armslegs', 'neck')]
MH = Path(__file__).resolve().parent / '.makehuman'


def descargar_makehuman():
    if (MH / 'makehuman/data/3dobjs/base.obj').exists():
        return
    git = lambda *a: subprocess.run(['git', *a], check=True)  # noqa: E731
    git('clone', '-q', '--filter=blob:none', '--no-checkout', MH_REPO, str(MH))
    git('-C', str(MH), 'sparse-checkout', 'set', *MH_CARPETAS)
    git('-C', str(MH), 'checkout', '-q', MH_COMMIT)


descargar_makehuman()
DATOS = MH / 'makehuman/data'

VB, CARAS_OBJ = [], []
grupo = None
for linea in open(DATOS / '3dobjs/base.obj'):
    if linea.startswith('v '):
        VB.append([float(x) for x in linea.split()[1:4]])
    elif linea.startswith('g '):
        grupo = linea.split()[1]
    elif linea.startswith('f '):
        CARAS_OBJ.append((grupo, [int(t.split('/')[0]) - 1 for t in linea.split()[1:]]))
VB = np.array(VB)


def objetivo(ruta, peso):
    """Suma un objetivo de forma de MakeHuman (índice, desplazamiento) a VB."""
    if peso == 0:
        return
    datos = np.loadtxt(DATOS / 'targets' / ruta, comments='#', ndmin=2)
    if datos.size == 0:  # la forma media es la base: sin cambios
        return
    VB[datos[:, 0].astype(int)] += peso * datos[:, 1:4]


# Hombre joven, muy musculado y fibroso, proporciones ideales.
MUSCULO, COMPLEXION = 1.0, 0.2
m_max = (MUSCULO - 0.5) * 2
w_min = (0.5 - COMPLEXION) * 2
for m, wm in (('maxmuscle', m_max), ('averagemuscle', 1 - m_max)):
    for w, ww in (('minweight', w_min), ('averageweight', 1 - w_min)):
        objetivo(f'macrodetails/universal-male-young-{m}-{w}.target', wm * ww)
        objetivo(f'macrodetails/proportions/male-young-{m}-{w}-idealproportions.target', wm * ww * 0.8)
for raza in ('african', 'asian', 'caucasian'):
    objetivo(f'macrodetails/{raza}-male-young.target', 1 / 3)
for nombre, peso in (('torso/torso-muscle-pectoral-incr', 0.5), ('torso/torso-muscle-dorsi-incr', 0.6),
                     ('torso/torso-vshape-incr', 0.5), ('neck/neck-scale-horiz-incr', 0.3)):
    objetivo(nombre + '.target', peso)
for lado in 'lr':
    for nombre, peso in (('upperarm-muscle-incr', 0.6), ('upperarm-shoulder-muscle-incr', 0.7), ('lowerarm-muscle-incr', 0.5),
                         ('upperleg-muscle-incr', 0.5), ('lowerleg-muscle-incr', 0.5)):
        objetivo(f'armslegs/{lado}-{nombre}.target', peso)
paso('forma aplicada')

ESQ = json.load(open(DATOS / 'rigs/default.mhskel'))
PESOS_MH = json.load(open(DATOS / 'rigs/default_weights.mhw'))['weights']


def hueso_mh(nombre, extremo='head'):
    return VB[ESQ['joints'][ESQ['bones'][nombre][extremo]]].mean(0)


# ---------------------------------------------------------------- mano cerrada
# Para agarrar (barras, mancuernas, poleas) los dedos se cierran: se doblan sus falanges con el
# esqueleto de MakeHuman, cada una sobre la anterior, y se guarda cuánto se mueve cada vértice.
# La app mezcla la mano abierta y la cerrada (mancu.glsl.ts → uAgarre).
def mano_cerrada(lado):
    j = lambda n, e='head': hueso_mh(f'{n}.{lado}', e)  # noqa: E731
    u = lambda v: v / np.linalg.norm(v)  # noqa: E731
    muneca = j('wrist')
    palma = u(np.cross(j('finger2-1') - muneca, j('finger5-1') - muneca))
    # La palma mira hacia donde queda el pulgar (está delante de ella).
    if (j('finger1-3', 'tail') - muneca) @ palma < 0:
        palma = -palma
    def giro(eje, ang):
        eje = u(eje)
        K = np.array([[0, -eje[2], eje[1]], [eje[2], 0, -eje[0]], [-eje[1], eje[0], 0]])
        return np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K
    transformado = {}  # hueso → (R, t): x' = R x + t
    dedos = {f'finger{d}-{k}': a for d, angs in ((2, (55, 80, 45)), (3, (60, 82, 45)), (4, (65, 85, 45)), (5, (70, 85, 45)),
                                                 (1, (-10, 25, 51))) for k, a in zip((1, 2, 3), angs)}
    for nombre, ang in dedos.items():  # en orden de la cadena: el padre ya está
        b = ESQ['bones'][f'{nombre}.{lado}']
        R0, t0 = transformado.get(b['parent'].split('.')[0], (np.eye(3), np.zeros(3)))
        cabeza = j(nombre)
        eje = np.cross(j(nombre, 'tail') - cabeza, palma)
        Rl = giro(eje, np.radians(ang))
        if nombre.startswith('finger1'):
            # El pulgar se opone: rodea la barra por el otro lado y se apoya sobre el índice y el corazón
            # (ángulos buscados para que su punta quede ahí). Barre además sobre la palma, al revés en cada mano.
            barre = {1: -39, 2: -10, 3: -7}[int(nombre[-1])] * (1 if lado == 'L' else -1)
            Rl = giro(palma, np.radians(barre)) @ Rl
        # Gira alrededor de la cabeza ya movida por el padre.
        c = R0 @ cabeza + t0
        R = Rl @ R0
        transformado[nombre] = (R, Rl @ (t0 - c) + c)
    cerrada = VB.copy()
    suma = np.zeros(len(VB))
    acumulado = np.zeros_like(VB)
    for nombre, lista in PESOS_MH.items():
        if not nombre.endswith('.' + lado):
            continue
        R, t = transformado.get(nombre.split('.')[0], (np.eye(3), np.zeros(3)))
        idx = np.array([x[0] for x in lista])
        w = np.array([x[1] for x in lista])[:, None]
        acumulado[idx] += w * (VB[idx] @ R.T + t)
        suma[idx] += w[:, 0]
    mover = np.zeros(len(VB), bool)
    for nombre in dedos:
        mover[[x[0] for x in PESOS_MH[f'{nombre}.{lado}']]] = True
    cerrada[mover] = acumulado[mover] / suma[mover, None]
    return cerrada - VB


DELTA_MANO = {'D': mano_cerrada('L'), 'I': mano_cerrada('R')}  # en decímetros de MakeHuman
paso('mano cerrada:', {k: int((np.abs(v).sum(1) > 0).sum()) for k, v in DELTA_MANO.items()})


# ---------------------------------------------------------------- esqueleto de la app
CUERPO_CARAS = [f for g, f in CARAS_OBJ if g == 'body']
SUELO = -VB[[i for f in CUERPO_CARAS for i in f]][:, 1].min()
a_app = lambda p: (np.asarray(p) + [0, SUELO, 0]) * 0.1  # noqa: E731  (decímetros → metros, pies en y = 0)
VA = a_app(VB)

J = {}
for lado, mh in (('D', 'L'), ('I', 'R')):
    J[f'hombro{lado}'] = a_app(hueso_mh(f'upperarm01.{mh}'))
    J[f'codo{lado}'] = a_app(hueso_mh(f'lowerarm01.{mh}'))
    J[f'muneca{lado}'] = a_app(hueso_mh(f'wrist.{mh}'))
    J[f'cadera{lado}'] = a_app(hueso_mh(f'upperleg01.{mh}'))
    J[f'rodilla{lado}'] = a_app(hueso_mh(f'lowerleg01.{mh}'))
    J[f'tobillo{lado}'] = a_app(hueso_mh(f'foot.{mh}'))
    J[f'punta{lado}'] = a_app(hueso_mh(f'toe3-1.{mh}'))
J['pelvis'] = (J['caderaD'] + J['caderaI']) / 2 + [0, 0.02, 0]
J['cuello'] = a_app(hueso_mh('neck01'))
J['cabeza'] = a_app(hueso_mh('head', 'tail'))

# Escala: las piernas, del largo de las de la app (figura.ts: L.muslo + L.tibia, a 0,0112 m por
# unidad), para que las posturas encajen sin estirar casi nada.
PIERNA_APP = (36 + 35) * 0.0112
pierna = np.linalg.norm(J['rodillaD'] - J['caderaD']) + np.linalg.norm(J['tobilloD'] - J['rodillaD'])
ESCALA = PIERNA_APP / pierna
VA *= ESCALA
J = {k: v * ESCALA for k, v in J.items()}

# Huesos (orden = el de la app): nombre, origen, final, padre.
HUESOS = [('tronco', 'pelvis', 'cuello', None), ('cabeza', 'cuello', 'cabeza', 'tronco')]
for lado in 'DI':
    HUESOS += [(f'brazo{lado}', f'hombro{lado}', f'codo{lado}', 'tronco'),
               (f'antebrazo{lado}', f'codo{lado}', f'muneca{lado}', f'brazo{lado}')]
for lado in 'DI':
    HUESOS += [(f'muslo{lado}', f'cadera{lado}', f'rodilla{lado}', 'tronco'),
               (f'tibia{lado}', f'rodilla{lado}', f'tobillo{lado}', f'muslo{lado}'),
               (f'pie{lado}', f'tobillo{lado}', f'punta{lado}', f'tibia{lado}')]
INDICE = {h[0]: i for i, h in enumerate(HUESOS)}
paso('largos:', {n: round(float(np.linalg.norm(J[b] - J[a])), 3) for n, a, b, _ in HUESOS if not n.endswith('I')})
paso('hombro', (J['hombroD'] - J['cuello']).round(3), 'cadera', (J['caderaD'] - J['pelvis']).round(3), 'alto', VA[:, 1].max().round(3))

# ---------------------------------------------------------------- pesos: de MakeHuman a 12 huesos
W = np.zeros((len(VB), len(HUESOS)))
for nombre, lista in PESOS_MH.items():
    lado = 'D' if nombre.endswith('.L') else 'I' if nombre.endswith('.R') else ''
    base = nombre.split('.')[0]
    if base.startswith('upperarm'):
        reparto = {'brazo' + lado: 1}
    elif base == 'shoulder01':
        reparto = {'brazo' + lado: 0.5, 'tronco': 0.5}
    elif base.startswith(('lowerarm', 'wrist', 'metacarpal', 'finger')):
        reparto = {'antebrazo' + lado: 1}
    elif base.startswith('upperleg'):
        reparto = {'muslo' + lado: 1}
    elif base.startswith('lowerleg'):
        reparto = {'tibia' + lado: 1}
    elif base.startswith(('foot', 'toe')):
        reparto = {'pie' + lado: 1}
    elif base in ('root', 'pelvis', 'clavicle', 'breast', 'neck01') or base.startswith('spine'):
        reparto = {'tronco': 1}
    elif base == 'neck02':
        reparto = {'tronco': 0.5, 'cabeza': 0.5}
    else:  # neck03, head y la cara
        reparto = {'cabeza': 1}
    idx = np.array([x[0] for x in lista])
    pw = np.array([x[1] for x in lista])
    for hueso, f in reparto.items():
        W[idx, INDICE[hueso]] += f * pw

# ---------------------------------------------------------------- brazos
unidad = lambda v: np.asarray(v) / np.linalg.norm(v)  # noqa: E731
# La malla base tiene el brazo corto y el antebrazo largo; una persona (y el dibujo de la app)
# tiene el brazo claramente más largo. Se estiran a lo largo de cada hueso, repartido con los
# pesos de la piel: el hombro no se mueve, el codo y la mano se desplazan.
BRAZO, ANTEBRAZO = 0.28, 0.215  # del hombro al codo y del codo a la muñeca (mancu3d.ts: LARGO, MANO)
for lado in 'DI':
    h, c, m = J['hombro' + lado], J['codo' + lado], J['muneca' + lado]
    u1, l1 = unidad(c - h), np.linalg.norm(c - h)
    u2, l2 = unidad(m - c), np.linalg.norm(m - c)
    d1, d2 = u1 * (BRAZO - l1), u2 * (ANTEBRAZO - l2)
    t1 = np.clip((VA - h) @ u1 / l1, 0, 1)[:, None]
    t2 = np.clip((VA - c) @ u2 / l2, 0, 1)[:, None]
    wb = W[:, INDICE['brazo' + lado], None]
    wa = W[:, INDICE['antebrazo' + lado], None]
    VA += wb * t1 * d1 + wa * (d1 + t2 * d2)
    J['codo' + lado] = c + d1
    J['muneca' + lado] = m + d1 + d2
paso('brazos:', {n: round(float(np.linalg.norm(J[b] - J[a])), 3) for n, a, b, _ in HUESOS[2:4]})

# El brazo solo arrastra su hombro. Los pesos de MakeHuman llegan (con un 10-30 %) hasta los
# dorsales y la clavícula: allí el brazo levantado mueve mucho, y el tronco se ensanchaba o se
# estrechaba según la postura. Se concentran alrededor de la articulación, más por debajo de la
# axila, y lo que se quita vuelve al tronco: así el cuerpo tiene siempre las mismas proporciones.
def rampa(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


for lado in 'DI':
    ib, it = INDICE['brazo' + lado], INDICE['tronco']
    juntos = W[:, ib] + W[:, it]
    f = np.divide(W[:, ib], juntos, out=np.zeros(len(W)), where=juntos > 0)
    bajo = rampa(J['hombro' + lado][1] - VA[:, 1], 0.02, 0.09)
    nuevo = np.where(W[:, it] > 0, rampa(f, 0.2 + 0.3 * bajo, 0.9 + 0.1 * bajo), f)
    W[:, ib], W[:, it] = juntos * nuevo, juntos * (1 - nuevo)

# Marcos de reposo, con las mismas reglas que marco() y huesos() en mancu3d.ts: columnas
# (lado, eje, flexión); la flexión hacia `hacia` (o `defecto` si el hueso está recto) y el
# lado hacia fuera del cuerpo.
def marco(a, b, hacia, defecto, fuera):
    u = unidad(b - a)
    v = hacia - a
    v = v - u * v.dot(u)
    if np.linalg.norm(v) < 0.02:
        v = defecto - u * defecto.dot(u)
    v = unidad(v)
    w = np.cross(u, v)
    if w.dot(fuera) < 0:
        w = -w
    return np.stack([w, u, v], 1)


Z = np.array([0, 0, 1.0])
ARRIBA = unidad(J['cuello'] - J['pelvis'])
ADELANTE = unidad(Z - ARRIBA * ARRIBA[2])
DERECHA = np.cross(ARRIBA, ADELANTE)
cab_arriba = unidad(J['cabeza'] - J['cuello'])
cab_adelante = unidad(Z - cab_arriba * cab_arriba[2])
MARCOS = {'tronco': np.stack([DERECHA, ARRIBA, ADELANTE], 1),
          'cabeza': np.stack([np.cross(cab_arriba, cab_adelante), cab_arriba, cab_adelante], 1)}
for i, lado in enumerate('DI'):
    fuera = DERECHA * (1 if i == 0 else -1)
    j = lambda n: J[n + lado]  # noqa: E731
    MARCOS['brazo' + lado] = marco(j('hombro'), j('codo'), j('muneca'), ADELANTE, fuera)
    MARCOS['antebrazo' + lado] = marco(j('codo'), j('muneca'), j('hombro'), ADELANTE, fuera)
    MARCOS['muslo' + lado] = marco(j('cadera'), j('rodilla'), j('tobillo'), -ADELANTE, fuera)
    MARCOS['tibia' + lado] = marco(j('rodilla'), j('tobillo'), 2 * j('tobillo') - j('punta'), -ADELANTE, fuera)
    u = unidad(j('punta') - j('tobillo'))
    w = MARCOS['tibia' + lado][:, 0]
    w = unidad(w - u * w.dot(u))
    MARCOS['pie' + lado] = np.stack([w, u, np.cross(w, u)], 1)

# ---------------------------------------------------------------- cara sin boca
# La malla base tiene boca: se quita su interior, cada borde que queda se cierra con un abanico
# de triángulos y los labios se relajan hacia la media de sus vecinos hasta dejar la piel lisa
# (el borde de la zona queda fijo).
boca_w = np.zeros(len(VB))
for nombre, lista in PESOS_MH.items():
    if nombre.split('.')[0] in ('oris01', 'oris02', 'oris03', 'oris04', 'oris05', 'oris06', 'oris07'):
        for i, x in lista:
            boca_w[i] = max(boca_w[i], x)
# El interior de la boca (lo que tiene piel delante, visto de frente) se quita.
arbol = BVHTree.FromPolygons([Vector(p) for p in VA], CUERPO_CARAS)
dentro = {i for i in np.where(boca_w > 0.01)[0]
          if arbol.ray_cast(Vector(VA[i]) + Vector((0, 0, 0.0015)), Vector((0, 0, 1)), 0.05)[0] is not None}
CUERPO_CARAS = [f for f in CUERPO_CARAS if not any(i in dentro for i in f)]
aristas = {}
for f in CUERPO_CARAS:
    for i in range(len(f)):
        e = tuple(sorted((f[i - 1], f[i])))
        aristas[e] = aristas.get(e, 0) + 1
borde = {}
for (a, b), n in aristas.items():
    if n == 1:
        borde.setdefault(a, []).append(b)
        borde.setdefault(b, []).append(a)
lazos, vistos = [], set()
for inicio in borde:
    if inicio in vistos:
        continue
    lazo, actual = [], inicio
    while actual not in vistos:
        vistos.add(actual)
        lazo.append(actual)
        actual = next((x for x in borde[actual] if x not in vistos), inicio)
    lazos.append(lazo)
paso('interior de la boca:', len(dentro), 'vértices; bordes:', [len(l) for l in lazos])
# Orden de cada abanico: el mismo sentido que las caras vecinas (cada arista del borde, al revés).
anterior = {}
for f in CUERPO_CARAS:
    for i in range(len(f)):
        a, b = f[i - 1], f[i]
        if aristas.get(tuple(sorted((a, b)))) == 1:
            anterior[b] = a
for lazo in lazos:
    centro = len(VA)
    VA = np.vstack([VA, VA[lazo].mean(0) + [0, 0, 0.004]])
    W = np.vstack([W, np.eye(len(HUESOS))[INDICE['cabeza']]])
    boca_w = np.append(boca_w, 1.0)
    CUERPO_CARAS += [[b, anterior[b], centro] for b in lazo]

vecinos = [set() for _ in VA]
for f in CUERPO_CARAS:
    for i in range(len(f)):
        vecinos[f[i]].add(f[i - 1])
        vecinos[f[i]].add(f[(i + 1) % len(f)])
vecinos = [list(v) for v in vecinos]
labio = np.where(boca_w > 0.03)[0]
fuerza_boca = np.clip(boca_w / 0.3, 0, 1)[labio, None]
for _ in range(120):
    media = np.array([VA[vecinos[i]].mean(0) for i in labio])
    VA[labio] += (media - VA[labio]) * fuerza_boca * 0.7
paso('boca alisada:', len(labio), 'vértices')

# Mano cerrada en metros de la app (los vértices nuevos de la boca no se mueven); 1 = derecha, 2 = izquierda.
AGARRE = np.zeros_like(VA)
AGARRE[:len(VB)] = (DELTA_MANO['D'] + DELTA_MANO['I']) * 0.1 * ESCALA
LADO_MANO = np.zeros(len(VA), int)
LADO_MANO[:len(VB)][np.abs(DELTA_MANO['D']).sum(1) > 0] = 1
LADO_MANO[:len(VB)][np.abs(DELTA_MANO['I']).sum(1) > 0] = 2


def normales(P, caras):
    n = np.zeros_like(P)
    for f in caras:
        for i in range(1, len(f) - 1):
            c = np.cross(P[f[i]] - P[f[0]], P[f[i + 1]] - P[f[0]])
            n[[f[0], f[i], f[i + 1]]] += c
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


# Muñeca y antebrazo: la app gira el antebrazo sobre su eje (pronación) más cuanto más cerca de
# la muñeca, y dobla la mano en la muñeca (palma plana en el suelo). Por vértice: cuánto sigue el
# giro (0 en el codo, 1 en la muñeca y la mano; con signo: + derecha, − izquierda) y cuánto es mano.
GIRO_ANTEBRAZO = np.zeros(len(VA))
PESO_MANO = np.zeros(len(VA))
for lado, mh, signo in (('D', 'L', 1), ('I', 'R', -1)):
    c, m = J['codo' + lado], J['muneca' + lado]
    t = np.clip((VA - c) @ unidad(m - c) / np.linalg.norm(m - c), 0, 1)
    GIRO_ANTEBRAZO += signo * t * W[:, INDICE['antebrazo' + lado]]
    for nombre, lista in PESOS_MH.items():
        if nombre.endswith('.' + mh) and nombre.split('.')[0].startswith(('wrist', 'metacarpal', 'finger')):
            for i, x in lista:
                PESO_MANO[i] += x
PESO_MANO = np.clip(PESO_MANO, 0, 1)
GIRO_ANTEBRAZO = np.clip(GIRO_ANTEBRAZO, -1, 1)


def ejes_mano(lado, mh):
    """Hacia los nudillos y hacia donde mira la palma, en reposo (con los brazos ya estirados)."""
    desplaza = J['muneca' + lado] - a_app(hueso_mh(f'wrist.{mh}')) * ESCALA
    nudillo = a_app(hueso_mh(f'finger3-1.{mh}')) * ESCALA + desplaza
    eje = unidad(nudillo - J['muneca' + lado])
    d2 = a_app(hueso_mh(f'finger2-1.{mh}')) * ESCALA
    d5 = a_app(hueso_mh(f'finger5-1.{mh}')) * ESCALA
    pulgar = a_app(hueso_mh(f'finger1-3.{mh}', 'tail')) * ESCALA + desplaza
    palma = np.cross(d2 - d5, eje)
    palma = unidad(palma - eje * palma.dot(eje))
    if (pulgar - J['muneca' + lado]) @ palma < 0:
        palma = -palma
    return eje, palma


EJES_MANO = {l: ejes_mano(l, mh) for l, mh in (('D', 'L'), ('I', 'R'))}

# Espalda: la app la redondea o la arquea (crunch, gato-camello) desplazando el tronco hacia
# delante o atrás, más en el medio que en la cadera y los hombros. Por vértice: la altura en el
# tronco (0 pelvis, 1 cuello) y cuánto pertenece al tronco.
ALTURA_ESPALDA = np.clip((VA - J['pelvis']) @ ARRIBA / np.linalg.norm(J['cuello'] - J['pelvis']), 0, 1)
PESO_ESPALDA = np.clip(W[:, INDICE['tronco']], 0, 1)
paso('manos en reposo:', {l: [np.round(x, 2).tolist() for x in e] for l, e in EJES_MANO.items()})
caras_mano = [f for f in CUERPO_CARAS if LADO_MANO[f].any()]
GIRO_NORMAL = normales(VA + AGARRE, caras_mano) - normales(VA, caras_mano)


# ---------------------------------------------------------------- Blender
def a_blender(v):
    return Vector((v[0], -v[2], v[1]))


def de_blender(v):
    return np.array((v[0], v[2], -v[1]))


bpy.ops.wm.read_factory_settings(use_empty=True)
escena = bpy.context.scene


def malla(nombre, caras):
    """Objeto de Blender con las caras dadas (índices de VB) y el índice en VB de cada vértice."""
    usados = sorted({i for f in caras for i in f})
    nuevo = {v: k for k, v in enumerate(usados)}
    me = bpy.data.meshes.new(nombre)
    me.from_pydata([a_blender(VA[i]) for i in usados], [], [[nuevo[i] for i in f] for f in caras])
    me.validate()
    ob = bpy.data.objects.new(nombre, me)
    escena.collection.objects.link(ob)
    return ob, np.array(usados)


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


cuerpo, idx_cuerpo = malla('Mancu', CUERPO_CARAS)
W_cuerpo = W[idx_cuerpo]
P_cuerpo = VA[idx_cuerpo]

# Pantalón: copia de la piel de la cadera y la parte alta de los muslos, cortada limpia en la
# cintura y a media pierna, separada unos milímetros y con grosor (se ve el dobladillo).
CINTURA = J['pelvis'][1] + 0.1
LARGO_PANTALON = 0.2
pierna = W_cuerpo[:, [INDICE['muslo' + l] for l in 'DI']].sum(1)
quedan = ((pierna + W_cuerpo[:, INDICE['tronco']]) > 0.6) & (P_cuerpo[:, 1] < CINTURA + 0.03) & (P_cuerpo[:, 1] > J['rodillaD'][1])
pantalon = bpy.data.objects.new('Pantalon', cuerpo.data.copy())
escena.collection.objects.link(pantalon)
bm = bmesh.new()
bm.from_mesh(pantalon.data)
bm.verts.ensure_lookup_table()
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not quedan[v.index]], context='VERTS')
cortes = [(np.array([0, CINTURA, 0]), np.array([0, 1.0, 0]))]
for lado in 'DI':
    a, b = J['cadera' + lado], J['rodilla' + lado]
    eje = unidad(b - a)
    cortes.append((a + eje * LARGO_PANTALON, eje))
for c, n in cortes:
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=a_blender(c), plane_no=a_blender(n), clear_outer=True)
bm.to_mesh(pantalon.data)
bm.free()
aplicar(pantalon, 'SOLIDIFY', thickness=0.004, offset=1.0, use_rim=True, use_even_offset=True)
for v in pantalon.data.vertices:
    v.co += v.normal * 0.003
aplicar(pantalon, 'SMOOTH', factor=0.5, iterations=4)
aplicar(pantalon, 'TRIANGULATE')
aplicar(cuerpo, 'TRIANGULATE')  # no cambia los vértices: idx_cuerpo sigue valiendo

# Ojos: la mancuerna del icono, blanca y sin pupilas: los globos oculares de MakeHuman y una
# barra fina entre ellos, sobre la nariz.
ojos, _ = malla('Ojos', [f for g, f in CARAS_OBJ if g in ('helper-l-eye', 'helper-r-eye')])
centro_ojo = {k: VA[[i for g, f in CARAS_OBJ if g == f'helper-{k}-eye' for i in f]].mean(0) for k in 'lr'}
bm = bmesh.new()
bm.from_mesh(ojos.data)
puntos_ojo = {k: VA[[i for g, f in CARAS_OBJ if g == f'helper-{k}-eye' for i in f]] for k in 'lr'}
radio_ojo = float(np.ptp(puntos_ojo['l'][:, 0]) / 2)
medio = (centro_ojo['l'] + centro_ojo['r']) / 2
cerca = (np.abs(P_cuerpo[:, 0]) < 0.006) & (np.abs(P_cuerpo[:, 1] - medio[1]) < 0.006)
medio = np.array([0, medio[1], P_cuerpo[cerca, 2].max() + 0.0015])  # sobre el puente de la nariz
largo_barra = float(np.linalg.norm(centro_ojo['l'] - centro_ojo['r'])) - 2 * radio_ojo * 0.75
g = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.0028, radius2=0.0028, depth=largo_barra)
for v in g['verts']:
    v.co = a_blender(medio + [v.co.z, v.co.y, v.co.x])  # eje del cono (z) → x de la app
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(ojos.data)
bm.free()
paso('cuerpo', len(cuerpo.data.vertices), 'pantalón', len(pantalon.data.vertices), 'ojos', len(ojos.data.vertices))

# ---------------------------------------------------------------- músculos por zonas
# Cada vértice de piel recibe el músculo de su zona (por su hueso y su posición en el marco del
# hueso); la fuerza baja suave en los bordes de la zona.
GRUPOS = ['pecho', 'espalda', 'hombro', 'biceps', 'triceps', 'antebrazo', 'core',
          'gluteo', 'cuadriceps', 'femoral', 'aductores', 'gemelo', 'tibial']


def local(p, hueso):
    """(lado, avance 0..1 a lo largo del hueso, flexión) de p en el marco del hueso."""
    _, a, b, _ = HUESOS[INDICE[hueso]]
    l = (p - J[a]) @ MARCOS[hueso]
    l[1] /= np.linalg.norm(J[b] - J[a])
    return l


HOMBRO_X = abs(J['hombroD'][0] - J['cuello'][0])


def zona(p, w):
    dueno = HUESOS[int(np.argmax(w))][0]
    lado = dueno[-1] if dueno[-1] in 'DI' else ('D' if p[0] > 0 else 'I')
    if dueno == 'tronco':
        x, t, z = local(p, 'tronco')
        x = abs(x)
        if z > 0:
            if t > 0.62 and x < HOMBRO_X * 0.95:
                return 'pecho'
            return 'core' if t > 0.05 else None
        if t > 0.3:
            return 'espalda'
        return 'gluteo' if t > -0.35 else None
    if dueno == 'cabeza':
        return None
    fuera, t, flex = local(p, dueno)
    if dueno.startswith('brazo'):
        if t < 0.3 or w[INDICE['tronco']] > 0.3:
            return 'hombro'
        return 'biceps' if flex > 0 else 'triceps'
    if dueno.startswith('antebrazo'):
        return 'antebrazo' if t < 0.95 else None
    if dueno.startswith('muslo'):
        if t < 0.15 and flex > 0:
            return 'gluteo'
        if fuera < -0.03 and abs(flex) < 0.045:
            return 'aductores'
        return 'femoral' if flex > 0.01 else 'cuadriceps'
    if dueno.startswith('tibia'):
        if flex > 0 and t < 0.75:
            return 'gemelo'
        if flex < 0 and fuera > -0.015 and t < 0.85:
            return 'tibial'
    return None


etiqueta = np.zeros((len(idx_cuerpo), len(GRUPOS)))
for i in range(len(idx_cuerpo)):
    z = zona(P_cuerpo[i], W_cuerpo[i])
    if z:
        etiqueta[i, GRUPOS.index(z)] = 1
pos_en = {v: k for k, v in enumerate(idx_cuerpo)}
vec_cuerpo = [[pos_en[x] for x in vecinos[j] if x in pos_en] or [k] for k, j in enumerate(idx_cuerpo)]
for _ in range(4):  # bordes suaves
    etiqueta = 0.5 * etiqueta + 0.5 * np.array([etiqueta[vs].mean(0) for vs in vec_cuerpo])
musculo = np.where(etiqueta.max(1) > 0.15, etiqueta.argmax(1), 255)
fuerza = np.clip((etiqueta.max(1) - 0.15) / 0.6, 0, 1)
paso('músculos:', {GRUPOS[k]: int((musculo == k).sum()) for k in range(len(GRUPOS))})


# ---------------------------------------------------------------- oclusión horneada
def bvh_de(obs):
    verts, polys = [], []
    for ob in obs:
        base = len(verts)
        verts += [v.co.copy() for v in ob.data.vertices]
        polys += [[base + i for i in poly.vertices] for poly in ob.data.polygons]
    return BVHTree.FromPolygons(verts, polys)


bvh = bvh_de([cuerpo, pantalon, ojos])
rng = np.random.default_rng(7)
DIRS = [Vector(d / np.linalg.norm(d)) for d in rng.normal(size=(64, 3))]


def oclusion(co, n):
    golpes, total = 0.0, 0.0
    for d in DIRS:
        c = d.dot(n)
        if c <= 0.05:
            continue
        total += c
        hit = bvh.ray_cast(co + n * 0.001, d, 0.12)
        if hit[0] is not None:
            golpes += c * (1 - hit[3] / 0.12)
    return 1 - golpes / max(total, 1e-6)


# ---------------------------------------------------------------- escena de Blender
arm_datos = bpy.data.armatures.new('Esqueleto')
esqueleto = bpy.data.objects.new('Esqueleto', arm_datos)
escena.collection.objects.link(esqueleto)
bpy.context.view_layer.objects.active = esqueleto
bpy.ops.object.mode_set(mode='EDIT')
for nombre, a, b, padre in HUESOS:
    eb = arm_datos.edit_bones.new(nombre)
    eb.head = a_blender(J[a])
    eb.tail = a_blender(J[b])
    if padre:
        eb.parent = arm_datos.edit_bones[padre]
bpy.ops.object.mode_set(mode='OBJECT')


def cuatro(w):
    """Los 4 huesos de más peso, normalizados."""
    orden = [int(k) for k in np.argsort(-w)[:4] if w[k] > 0.005] or [int(np.argmax(w))]
    s = sum(w[k] for k in orden)
    return [(k, float(w[k] / s)) for k in orden]


kd = KDTree(len(cuerpo.data.vertices))
for v in cuerpo.data.vertices:
    kd.insert(v.co, v.index)
kd.balance()

MATERIAL = {'piel': 0, 'pantalon': 1, 'ojo': 2}
COLOR = {0: (0.38, 0.55, 0.96), 1: (0.1, 0.11, 0.17), 2: (0.97, 0.97, 0.97)}
datos = []  # por vértice: posición, normal, huesos y pesos, material, músculo, fuerza, oclusión
caras = []
for ob, mat in ((cuerpo, 'piel'), (pantalon, 'pantalon'), (ojos, 'ojo')):
    ob.data.shade_smooth()
    base = len(datos)
    grupos = {h[0]: ob.vertex_groups.new(name=h[0]) for h in HUESOS}
    for v in ob.data.vertices:
        if mat == 'piel':
            w = cuatro(W_cuerpo[v.index])
            m, f = (int(musculo[v.index]), int(round(fuerza[v.index] * 255))) if musculo[v.index] != 255 else (255, 0)
        elif mat == 'pantalon':
            w, m, f = cuatro(W_cuerpo[kd.find(v.co)[1]]), 255, 0
        else:
            w, m, f = [(INDICE['cabeza'], 1.0)], 255, 0
        ao = 1.0 if mat == 'ojo' else oclusion(v.co, v.normal)
        for hi, peso in w:
            grupos[HUESOS[hi][0]].add([v.index], peso, 'REPLACE')
        n = de_blender(v.normal)
        if mat == 'piel' and LADO_MANO[idx_cuerpo[v.index]]:
            k = idx_cuerpo[v.index]
            agarre, lado_mano, n2 = AGARRE[k], int(LADO_MANO[k]), unidad(n + GIRO_NORMAL[k])
        else:
            agarre, lado_mano, n2 = np.zeros(3), 0, n
        giro, mano = (GIRO_ANTEBRAZO[idx_cuerpo[v.index]], PESO_MANO[idx_cuerpo[v.index]]) if mat == 'piel' else (0.0, 0.0)
        k = idx_cuerpo[v.index] if mat == 'piel' else idx_cuerpo[kd.find(v.co)[1]] if mat == 'pantalon' else None
        espalda = (ALTURA_ESPALDA[k], PESO_ESPALDA[k]) if k is not None else (0.0, 0.0)
        lado_mano += 4 * round(espalda[0] * 4000)
        datos.append((de_blender(v.co), n, w, MATERIAL[mat], m, f, ao, agarre, lado_mano, n2, giro, mano, espalda[1]))
    caras += [[base + i for i in poly.vertices] for poly in ob.data.polygons]
    capa = ob.data.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    for i in range(len(ob.data.vertices)):
        ao = datos[base + i][6]
        capa.data[i].color = (*(x * (0.55 + 0.45 * ao) for x in COLOR[MATERIAL[mat]]), 1)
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
    paso(f'pesos y oclusión: {ob.name}')

# La mano cerrada también como forma en Blender (Agarre).
cuerpo.shape_key_add(name='Base')
forma = cuerpo.shape_key_add(name='Agarre')
for i, v in enumerate(cuerpo.data.vertices):
    forma.data[i].co = v.co + a_blender(AGARRE[idx_cuerpo[i]]) - a_blender(np.zeros(3))
paso('total', len(datos), 'vértices', len(caras), 'triángulos')
assert len(datos) < 65536

# ---------------------------------------------------------------- mancu.bin (para la app)
# Cabecera JSON (huesos con su origen, final y marco de reposo por columnas) y, por vértice,
# 36 bytes: posición (3 × int16, cuantizada a la caja, y el giro del antebrazo × 32767), normal
# (3 × int8, y cuánto es mano × 127), 4 huesos (uint8),
# 4 pesos (uint8 /255), material, músculo, fuerza y oclusión (uint8), lo que se mueve al cerrar
# la mano (3 × int16 en unidades de `agarre` metros, y el lado: 1 derecha, 2 izquierda, más 4 ×
# la altura en el tronco × 4000) y la normal con la mano cerrada (3 × int8, y cuánto es tronco
# × 127). Después los triángulos (3 × uint16).
Pt = np.array([d[0] for d in datos])
lo, hi = Pt.min(0) - 1e-4, Pt.max(0) + 1e-4
r5 = lambda a: [round(float(x), 5) for x in np.ravel(a)]  # noqa: E731
ESCALA_AGARRE = round(float(np.abs(AGARRE).max()) / 32000 + 1e-7, 9)
cabecera = json.dumps({
    'vertices': len(datos), 'triangulos': len(caras), 'min': r5(lo), 'max': r5(hi),
    'huesos': [{'nombre': n, 'a': r5(J[a]), 'b': r5(J[b]), 'marco': r5(MARCOS[n].T)} for n, a, b, _ in HUESOS],
    'juntas': {k: r5(v) for k, v in J.items()},
    'agarre': ESCALA_AGARRE,
    'manos': {l: {'eje': r5(e), 'palma': r5(p)} for l, (e, p) in EJES_MANO.items()},
}, separators=(',', ':')).encode()
cabecera += b' ' * (-len(cabecera) % 4)
q = np.round((Pt - lo) / (hi - lo) * 65535 - 32768).astype(np.int16)
binario = bytearray()
for i, d in enumerate(datos):
    n = unidad(d[1])
    js = [x[0] for x in d[2]] + [0] * (4 - len(d[2]))
    ws = [round(x[1] * 255) for x in d[2]] + [0] * (4 - len(d[2]))
    ws[0] += 255 - sum(ws)
    binario += struct.pack('<4h', *q[i].tolist(), round(d[10] * 32767))
    binario += struct.pack('<4b', *[max(-127, min(127, round(c * 127))) for c in n], round(d[11] * 127))
    binario += bytes(js) + bytes(ws)
    binario += bytes([d[3], d[4], d[5], max(0, min(255, round(d[6] * 255)))])
    binario += struct.pack('<4h', *[round(x / ESCALA_AGARRE) for x in d[7]], d[8])
    binario += struct.pack('<4b', *[max(-127, min(127, round(c * 127))) for c in unidad(d[9])], round(d[12] * 127))
for c in caras:
    binario += struct.pack('<3H', *c)
binario += b'\0' * (-len(binario) % 4)
(SALIDA / 'mancu.bin').write_bytes(b'MNC2' + struct.pack('<I', len(cabecera)) + cabecera + bytes(binario))
paso('mancu.bin', (SALIDA / 'mancu.bin').stat().st_size, 'bytes')

bpy.ops.wm.save_as_mainfile(filepath=str((SALIDA / 'mancu.blend').resolve()))
bpy.ops.export_scene.gltf(filepath=str((SALIDA / 'mancu.glb').resolve()), export_format='GLB', export_skins=True, export_animations=False)

# ---------------------------------------------------------------- renders de comprobación
if RENDER:
    for ob in (cuerpo, pantalon):
        sub = ob.modifiers.new('Suave', 'SUBSURF')
        sub.levels = sub.render_levels = 1
    escena.render.engine = 'CYCLES'
    escena.cycles.samples = 48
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
    for nombre, energia, tam, pos in (('Clave', 110, 2.2, (1.6, 2.6, 2.0)), ('Relleno', 35, 3, (-2.4, 1.4, 1.6)),
                                      ('Contraluz', 90, 1.5, (-0.8, 2.3, -2.4))):
        luz = bpy.data.objects.new(nombre, bpy.data.lights.new(nombre, 'AREA'))
        luz.data.energy = energia
        luz.data.size = tam
        luz.location = a_blender(pos)
        luz.rotation_euler = (a_blender((0, 1.0, 0)) - luz.location).to_track_quat('-Z', 'Y').to_euler()
        escena.collection.objects.link(luz)
    cam = bpy.data.objects.new('Camara', bpy.data.cameras.new('Camara'))
    cam.data.lens = 60
    escena.collection.objects.link(cam)
    escena.camera = cam
    alto = float(Pt[:, 1].max())
    vistas = [('frente', 20, 0.2, 4.2, (0, alto / 2, 0)), ('lado', 90, 0.2, 4.2, (0, alto / 2, 0)), ('espalda', 200, 0.2, 4.2, (0, alto / 2, 0)),
              ('cara', 15, 0.02, 0.75, (0, float(J['cabeza'][1]) - 0.1, 0.05)), ('mano', 60, 0.05, 0.6, tuple(J['munecaD'] + (J['munecaD'] - J['codoD']) * 0.4)),
              ('puno', 60, 0.05, 0.6, tuple(J['munecaD'] + (J['munecaD'] - J['codoD']) * 0.4)),
              ('puno2', -30, 0.05, 0.6, tuple(J['munecaD'] + (J['munecaD'] - J['codoD']) * 0.4))]
    solo = next((a.split('=')[1].split(',') for a in sys.argv if a.startswith('--vistas=')), None)
    for nombre, giro, sube, dist, (fx, fy, fz) in vistas:
        if solo and nombre not in solo:
            continue
        a = math.radians(giro)
        cam.location = a_blender((fx + math.sin(a) * dist, fy + sube, fz + math.cos(a) * dist))
        cam.rotation_euler = (a_blender((fx, fy, fz)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cuerpo.data.shape_keys.key_blocks['Agarre'].value = 1.0 if nombre.startswith('puno') else 0.0
        escena.render.filepath = str((SALIDA / f'vista-{nombre}.png').resolve())
        bpy.ops.render.render(write_still=True)
        paso('render', nombre)
