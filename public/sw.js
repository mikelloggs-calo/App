// Service worker de "Entreno y compra".
//
// - Al instalar: precachea la página principal, el manifest, los iconos y TODOS los archivos
//   del build (/assets/, con hash), para abrir cualquier pantalla sin conexión. Los archivos
//   con hash que ya estaban en una caché anterior se copian de ella en vez de descargarse.
// - Navegación: primero la red (con navigation preload), con copia de la página principal
//   para usarla sin conexión.
// - data/ (precios: data/precios/index.json y data/precios/<cadena>.json): primero la red,
//   con copia en caché (acotada a MAX_DATOS archivos); sin red o si tarda, la copia.
// - /assets/, iconos y manifest: primero la caché.
// - Nunca intercepta ni guarda peticiones a otros orígenes (fotos de las tiendas) ni
//   respuestas opacas, parciales o con error.
// - Al activar: borra las cachés de builds y versiones anteriores.
//
// Actualizaciones: el SW nuevo espera a que la app le pida activarse (src/pwa.ts) para no
// cambiar los archivos bajo una página abierta. Para forzar que todos los dispositivos
// descarguen todo de nuevo (también los precios guardados), sube VERSION.
const VERSION = 'v2';
// vite.config.ts rellena estas dos constantes al construir (lista de /assets/ y huella).
const ARCHIVOS = [];
const BUILD = 'dev';

const PREFIJO = 'entreno-';
const CACHE_APP = `${PREFIJO}app-${VERSION}-${BUILD}`;
const CACHE_DATOS = `${PREFIJO}datos-${VERSION}`;
const CACHES_ACTUALES = [CACHE_APP, CACHE_DATOS];
/** Archivos de datos guardados como máximo (índice + una por cadena, con margen). */
const MAX_DATOS = 16;
/** No se guarda en caché una respuesta de datos mayor que esto. */
const MAX_BYTES_DATO = 20 * 1024 * 1024;
const ESPERA_RED_MS = 4000;

// Todo relativo al ámbito del SW: funciona igual en / que en /App/ (GitHub Pages).
const BASE = self.registration.scope;
const url = (ruta) => new URL(ruta, BASE).href;
const INICIO = url('./');
const DATOS = url('data/');
const ASSETS = url('assets/');
const FIJOS = ['manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'].map(url);

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    (async () => {
      // Quien venga de la v1 (un solo archivo JS, sin pantallas por separado) puede
      // activarse ya: la página abierta no necesita nada más de la caché antigua.
      const migracion = (await caches.keys()).includes(`${PREFIJO}app-v1`);
      await precachear();
      if (migracion) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      const nombres = await caches.keys();
      await Promise.all(nombres.filter((n) => n.startsWith(PREFIJO) && !CACHES_ACTUALES.includes(n)).map((n) => caches.delete(n)));
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
      await self.clients.claim();
    })(),
  );
});

// La app (src/pwa.ts) pide activar la versión nueva cuando es seguro recargar.
self.addEventListener('message', (evento) => {
  if (evento.data && evento.data.tipo === 'activar') self.skipWaiting();
});

self.addEventListener('fetch', (evento) => {
  const peticion = evento.request;
  if (peticion.method !== 'GET') return;
  // Otros orígenes (fotos de las tiendas…): los gestiona el navegador; no se guardan.
  if (!peticion.url.startsWith(BASE)) return;
  const ruta = sinQuery(peticion.url);

  if (peticion.mode === 'navigate') {
    evento.respondWith(navegacion(evento));
  } else if (ruta.startsWith(DATOS)) {
    evento.respondWith(datos(peticion, ruta));
  } else if (ruta.startsWith(ASSETS) || FIJOS.includes(ruta)) {
    evento.respondWith(primeroCache(peticion));
  }
});

const sinQuery = (u) => u.split(/[?#]/)[0];

/** Solo se guardan respuestas completas, correctas y del propio origen. */
const guardable = (r) => r && r.status === 200 && r.type === 'basic';

async function precachear() {
  const cache = await caches.open(CACHE_APP);
  const urls = [INICIO, ...FIJOS, ...ARCHIVOS.map(url)];
  await Promise.all(
    urls.map(async (u) => {
      // Los archivos con hash no cambian nunca: si ya están en otra caché, se reutilizan.
      if (u.startsWith(ASSETS)) {
        const previa = await caches.match(u, { ignoreVary: true });
        if (previa) return cache.put(u, previa);
      }
      // cache: 'reload' evita copias viejas de la caché HTTP (GitHub Pages guarda 10 min).
      const r = await fetch(new Request(u, { cache: 'reload' }));
      if (!guardable(r)) throw new Error(`No se pudo precachear ${u} (HTTP ${r.status})`);
      await cache.put(u, r);
    }),
  );
}

/** Espera a la red como mucho `ms`; después responde null (la red sigue en segundo plano). */
function conLimite(promesa, ms) {
  return Promise.race([promesa, new Promise((ok) => setTimeout(() => ok(null), ms))]);
}

async function navegacion(evento) {
  const peticion = evento.request;
  const cache = await caches.open(CACHE_APP);
  const ruta = sinQuery(peticion.url);
  const esInicio = ruta === INICIO || ruta === url('index.html');
  const red = (async () => {
    const r = (await evento.preloadResponse) || (await fetch(peticion));
    if (esInicio && guardable(r)) await cache.put(INICIO, r.clone());
    return r;
  })();
  evento.waitUntil(red.catch(() => {}));
  const copia = await cache.match(INICIO, { ignoreVary: true });
  try {
    const r = copia ? await conLimite(red, ESPERA_RED_MS) : await red;
    // Si la red tarda o responde con error (404, 500…) y hay copia, mejor la copia.
    if (r && (r.ok || !copia)) return r;
    return copia;
  } catch {
    if (copia) return copia;
    return new Response(
      '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sin conexión</title>' +
        '<p>Sin conexión. Abre la app con internet una vez para poder usarla sin red.</p></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
}

/** Datos (precios): primero la red; la copia guardada si no hay red, tarda o falla. */
async function datos(peticion, clave) {
  const cache = await caches.open(CACHE_DATOS);
  const red = fetch(peticion).then(async (r) => {
    const tamano = Number(r.headers.get('Content-Length') || 0);
    if (guardable(r) && tamano <= MAX_BYTES_DATO) await guardarAcotado(cache, clave, r.clone());
    return r;
  });
  red.catch(() => {}); // si al final se usa la copia, que un fallo de red no quede sin atender
  const copia = await cache.match(clave, { ignoreVary: true });
  try {
    const r = copia ? await conLimite(red, ESPERA_RED_MS) : await red;
    if (r && (r.ok || !copia)) return r;
    return copia;
  } catch (e) {
    if (copia) return copia;
    throw e;
  }
}

/** Guarda y deja como mucho MAX_DATOS entradas (se borran las escritas hace más tiempo). */
async function guardarAcotado(cache, clave, respuesta) {
  await cache.delete(clave);
  await cache.put(clave, respuesta);
  const claves = await cache.keys();
  await Promise.all(claves.slice(0, Math.max(0, claves.length - MAX_DATOS)).map((k) => cache.delete(k)));
}

/** Primero la caché; si no está, la red (y se guarda). */
async function primeroCache(peticion) {
  const cache = await caches.open(CACHE_APP);
  // ignoreVary: algunos servidores mandan «Vary: Origin» y los <script crossorigin>
  // llevan cabecera Origin; sin esto la copia guardada no se encontraría.
  const guardada = await cache.match(peticion, { ignoreVary: true, ignoreSearch: true });
  if (guardada) return guardada;
  const r = await fetch(peticion);
  if (guardable(r)) await cache.put(sinQuery(peticion.url), r.clone());
  return r;
}
