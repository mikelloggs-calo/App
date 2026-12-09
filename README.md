# Mancu

Mancu (por la mancuerna de sus ojos) es la mascota y el nombre de esta app web personal, instalable en el iPhone, que junta en un solo sitio el **entrenamiento**, el **plan de comidas** y la **lista de la compra con precios reales** de supermercados españoles. Funciona sin conexión una vez abierta por primera vez.

## Secciones

- **Hoy**: resumen del día; el entreno que toca, las comidas previstas y la compra pendiente.
- **Entreno**: rutinas y registro de series, repeticiones y pesos.
- **Plan y sugerencias** (Entreno → tarjeta de sugerencias): con al menos 2 sesiones de cada ejercicio propone el peso de la próxima vez (progresión doble: sube cuando completas todas las series con las repeticiones objetivo dos veces seguidas; baja un poco si te quedas corto), ajusta repeticiones, propone cambiar un ejercicio estancado por otro del mismo movimiento y añadir ejercicios a los músculos con pocas series en tu semana. El salto de peso sale de los pesos que ya usas (encaja con tu máquina). Nada cambia en tus rutinas hasta que pulsas el botón; los pesos se rellenan solos al empezar la rutina y puedes decir «Mantener». Lógica en `src/lib/sugerencias.ts`.
- **Cambiar ejercicio** (botón ⇄ en el entreno y en el editor de rutinas): alternativas que trabajan lo mismo, primero el mismo patrón de movimiento con otro material, luego movimientos parecidos y el mismo músculo (`src/data/movimientos.ts`, `src/lib/sustitutos.ts`). En pleno entreno, las series ya hechas se quedan con el ejercicio original.
- **Cómo se hace cada ejercicio** (toca el nombre del ejercicio, o el botón ⓘ en las listas): lo enseña Mancu, la mascota, **en 3D** (humanoide azul mate con cada músculo marcado, pantalón corto y los ojos de mancuerna; el músculo que trabaja el ejercicio se ilumina en naranja). Se gira deslizando el dedo (o con las flechas). Animación propia con su máquina, barra o mancuernas (funciona sin conexión; con «reducir movimiento» empieza en pausa, en la postura final), pasos, errores frecuentes y un botón «Ver vídeos en YouTube» que abre la búsqueda del ejercicio. Animaciones en `src/screens/entreno/demostracion/`: cada ejercicio tiene una postura inicial y otra final (esqueleto 2D con cinemática inversa, `figura.ts` y `variantes.ts`); `mancu3d.ts` las pasa a un esqueleto en 3D, que mueve la malla de Mancu (`mancu.bin`, modelada en Blender: ver «El modelo 3D de Mancu») con *skinning* en WebGL2 y sombras (sin librerías, un solo contexto compartido en `motor3d.ts`; shaders en `mancu.glsl.ts`). Sin WebGL2 se ve la animación 2D. Textos en `src/data/tecnica.ts`.
- **Calentamiento** (en el entreno, antes de la primera serie): estiramientos dinámicos para todo el entreno sin repetir, y en cada ejercicio «Calentar» con sus estiramientos y las series de aproximación calculadas con el peso de hoy (50 % × 8, 75 % × 3…, redondeadas a tu salto de peso; no se apuntan). Son dinámicos porque mantener estiramientos estáticos largos justo antes de levantar puede restar fuerza; esos quedan para el final. Datos en `src/data/calentamiento.ts`.
- **Panel**: gráficas de tu entreno (evolución de cada ejercicio, volumen semanal, consistencia, series por músculo, este mes frente al anterior, récords) y qué supermercado sale más barato para tu compra.
- **Comidas**: plan de comidas semanal variado según tu estilo de alimentación, las raciones y los alimentos que prefieres evitar.
- **Compra**: lista de la compra generada a partir del plan, con el precio de cada producto en Mercadona, Dia, Carrefour, Lidl y Aldi para elegir dónde sale más barato.
- **Menú / Preferencias**: estilo de alimentación, comidas al día, raciones, alimentos a evitar, rutinas y copia de seguridad.
- **Ajustes**: tema (sistema, claro u oscuro) y supermercados activos; solo se descargan los precios de los activos.

## Instalarla en el iPhone

1. Abre la dirección de la app en **Safari** (por ejemplo `https://mikelloggs-calo.github.io/App/`).
2. Pulsa el botón **Compartir** (el cuadrado con la flecha hacia arriba).
3. Elige **Añadir a pantalla de inicio** y confirma.

Se abrirá a pantalla completa, como una app más, y funcionará sin conexión (con los últimos precios que haya descargado).

## De dónde salen los datos

### Precios

- Los precios vienen de [EasyCompra-datos](https://github.com/elopositor/EasyCompra-datos), que publica cada día el catálogo online de **Mercadona, Dia, Carrefour y Lidl** leído de sus webs.
- **Aldi** no está en esa fuente: se lee de su propia web (aldi.es) en el mismo proceso diario (`scripts/aldi.ts`). Son precios de la Península; si su web falla o cambia, ese día se publica sin Aldi.
- Se usan solo para **uso personal y no comercial**. Pueden estar **desfasados o tener errores** (precios de otra zona, ofertas que ya han acabado, tamaños mal leídos…): compruébalos en la tienda antes de decidir.
- Alternativa: OpenCesta, que además guarda el histórico de precios.

### Sin conteo de calorías

La app **no cuenta calorías ni nutrientes, ni registra el peso corporal**, a propósito: está pensada para planificar comidas variadas y hacer la compra, sin números que puedan generar una relación negativa con la comida. Las recetas usan raciones normales por persona.

Si la relación con la comida te preocupa, habla con tu médico o con un profesional especializado.

## Seguridad y privacidad

### Tus datos

- Todo lo que introduces (preferencias, entrenos, comidas, lista de la compra, ajustes) se guarda **solo en el propio iPhone**, en el almacenamiento del navegador. No hay servidor, cuentas, analítica ni cookies, y nada de eso está en este repositorio.
- Haz de vez en cuando una **copia de seguridad desde el Menú**: si borras los datos de Safari o la app de la pantalla de inicio, se pierden. La copia es un archivo JSON sin cifrar: guárdala en un sitio de confianza (Archivos, iCloud Drive).
- Al **importar una copia**, la app la valida antes de usarla (`src/lib/seguridad.ts`): tamaño máximo de 15 MB, tipos y rangos de cada campo, longitud de textos y listas, números finitos y sin claves como `__proto__`. Lo que no es válido se descarta y se sustituye por el valor inicial; los campos desconocidos (p. ej. datos corporales de versiones antiguas) se eliminan.

### Qué se conecta a internet

- Al abrir la app **no se hace ninguna petición a terceros**: las fuentes son las del sistema y todo (código, iconos, precios) se sirve desde el mismo sitio.
- Solo se descargan los precios de los **supermercados activados en Ajustes** (`data/precios/index.json` y `data/precios/<cadena>.json`).
- Las **fotos de productos** se cargan desde los servidores de cada tienda solo al ver la lista de la compra, y sin enviar desde qué página se piden (`Referrer-Policy: no-referrer`).
- Los enlaces a las tiendas y a YouTube (vídeos de un ejercicio, solo si pulsas el botón) se abren en otra pestaña con `rel="noopener noreferrer"`.

### Protecciones del navegador

- **Content Security Policy** estricta (`politicaCSP` en `src/lib/seguridad.ts`): solo se ejecuta código y CSS del propio sitio (nada en línea ni `eval`), las imágenes externas solo pueden venir de los servidores de fotos de las tiendas (`DOMINIOS_FOTOS`), no hay conexiones a otros sitios, ni plugins, ni formularios que envíen datos fuera. Además exige **Trusted Types**: ningún código puede escribir HTML como texto; la única política (`sw`) solo admite la URL del service worker.
- En **GitHub Pages** la CSP va en una `<meta>` de `index.html`, que `vite.config.ts` inserta al construir (en `npm run dev` no se pone, porque Vite usa código en línea para la recarga en caliente). GitHub Pages **no permite cabeceras HTTP propias**, así que allí no hay `frame-ancestors` (no funciona en `<meta>`), `X-Content-Type-Options` ni `Permissions-Policy`.
- En **Cloudflare Pages o Netlify** se aplican también las cabeceras de `public/_headers`: la misma CSP más `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Permissions-Policy` (cámara, micrófono, ubicación, pagos… desactivados), `Referrer-Policy`, `Cross-Origin-Opener-Policy` y caché larga para `/assets/`. Si una cadena cambia el servidor de sus fotos, añádelo a `DOMINIOS_FOTOS`; la prueba de `src/lib/seguridad.test.ts` te recordará actualizar `public/_headers`.
- El **service worker** (`public/sw.js`) solo guarda en caché archivos del propio sitio con respuesta correcta (nunca las fotos de las tiendas ni respuestas opacas), y la caché de precios está acotada.
- El workflow de despliegue usa permisos mínimos (el build solo lee el repositorio; publicar se concede solo al job que despliega), `npm ci --ignore-scripts` y no guarda el token de GitHub en el checkout.

## Cómo se actualizan los precios

Un workflow de GitHub Actions (`.github/workflows/desplegar.yml`) se ejecuta **cada día a las 06:47 UTC**, después de que EasyCompra-datos se actualice (06:00 UTC), y también en cada `push` a `main` o a mano:

1. Instala dependencias y pasa las pruebas.
2. Descarga los precios del día (`npm run precios` genera `public/data/precios/`: `index.json` y un archivo por supermercado). Si falla, reintenta; si sigue fallando, el job falla con un mensaje claro y **no se publica nada**: la versión ya desplegada sigue funcionando con los precios anteriores.
3. Construye la app y la publica en GitHub Pages.

En el iPhone, la app pide primero a la red la página y los precios (y guarda una copia); sin conexión usa la última copia guardada.

## Desarrollo

Necesitas Node 22.18 o superior.

```sh
npm install        # dependencias
npm run precios    # descarga los precios del día a public/data/precios/
npm run dev        # servidor de desarrollo
npm test           # pruebas (Vitest)
npm run build      # comprobación de tipos y build de producción en dist/
npm run preview    # sirve dist/ para probar la PWA (el service worker solo se activa en producción)
npm run tamano     # tamaño inicial de JS y CSS (gzip) del build
npm run iconos     # regenera los iconos de public/icons/ (necesita Playwright)
```

El service worker está en `public/sw.js`. Cada build le escribe la lista de archivos y su huella, así que se actualiza solo cuando cambia el código. Sube la constante `VERSION` solo si quieres forzar que todos los dispositivos borren su caché entera.

### El modelo 3D de Mancu

`modelo/mancu.py` modela a Mancu con Blender usado como módulo de Python (`pip install bpy`, Python 3.13). Parte de la malla base de [MakeHuman](https://github.com/makehumancommunity/makehuman) (CC0), que se descarga sola la primera vez en `modelo/.makehuman/`: proporciones de persona, musculado y fibroso, piel lisa sin boca, ojos de mancuerna, pantalón corto, zonas de cada músculo y pesos para los 12 huesos de la app. Su forma es fija. Además guarda la mano cerrada (los dedos doblados con el esqueleto de MakeHuman), para que agarre barras, mancuernas y poleas, y por vértice cuánto sigue el giro del antebrazo, cuánto es mano y su altura en el tronco: el sombreador dobla la muñeca (la palma se apoya plana en flexiones y planchas) y redondea o arquea la espalda (crunch, gato y camello). `--vistas=puno` renderiza la mano cerrada.

```sh
python modelo/mancu.py salida/ --render     # mancu.blend, mancu.glb, mancu.bin y renders de comprobación
cp salida/mancu.bin src/screens/entreno/demostracion/
npm test                                    # comprueba que el esqueleto de la malla encaja con mancu3d.ts
```

Si cambias largos o posiciones de articulaciones en el modelo, ajusta `LARGO`, `HOMBRO`, `CADERA` y `MANO` en `mancu3d.ts`: las pruebas avisan si no coinciden.

## Despliegue en GitHub Pages

1. En el repositorio de GitHub, ve a **Settings → Pages**.
2. En **Build and deployment → Source**, elige **GitHub Actions**.
3. Lanza el workflow **Desplegar** desde la pestaña **Actions** (o haz un `push` a `main`). La app quedará en `https://mikelloggs-calo.github.io/App/`.

> **Atención:** este repositorio es **privado**, y GitHub Pages en repositorios privados **requiere un plan de pago** (GitHub Pro o superior). Alternativas:
>
> - **Hacer el repositorio público.** Tus datos personales no están en el repositorio (se guardan en el iPhone), así que no se expone nada privado.
> - **Desplegar `dist/` en otro servicio** gratuito, como [Cloudflare Pages](https://pages.cloudflare.com) o [Netlify](https://www.netlify.com), con el comando de build `npm run precios && npm run build` y la carpeta de salida `dist`. Para tener los precios del día, programa allí una reconstrucción diaria (por ejemplo, con un *deploy hook* llamado desde un workflow programado).
