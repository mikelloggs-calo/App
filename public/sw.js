// Service worker de "Entreno y compra".
//
// - Al instalar: precachea la página principal, el manifest, los iconos, los recursos
//   (/assets/ con hash) que enlaza index.html y, si se puede, los precios del día.
// - Navegación y data/precios.json: primero la red (con copia en caché para usarla sin
//   conexión); si no hay red o tarda demasiado, la copia guardada.
// - /assets/ (con hash) e iconos: primero la caché.
// - Fuentes de Google: primero la caché.
// - Al activar: borra las cachés de versiones anteriores.
//
// Para forzar que todos los iPhone descarguen todo de nuevo, sube VERSION.
const VERSION = 'v1';
const PREFIJO = 'entreno-';
const CACHE_APP = `${PREFIJO}app-${VERSION}`;
const CACHE_DATOS = `${PREFIJO}datos-${VERSION}`;
const CACHE_FUENTES = `${PREFIJO}fuentes-${VERSION}`;
const CACHES_ACTUALES = [CACHE_APP, CACHE_DATOS, CACHE_FUENTES];

// Todo relativo al ámbito del SW: funciona igual en / que en /App/ (GitHub Pages).
const BASE = self.registration.scope;
const url = (ruta) => new URL(ruta, BASE).href;
const INICIO = url('./');
const PRECIOS = url('data/precios.json');
const ESPERA_RED_MS = 4000;

const PRECACHE = ['./', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'].map(url);

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_APP);
      const respuesta = await fetch(INICIO, { cache: 'reload' });
      if (!respuesta.ok) throw new Error(`No se pudo precachear la página principal (HTTP ${respuesta.status})`);
      const html = await respuesta.clone().text();
      await cache.put(INICIO, respuesta);
      await cache.addAll(PRECACHE.filter((u) => u !== INICIO));
      await cache.addAll(recursosDe(html));
      // Precios: no es grave si fallan aquí; se guardarán en la primera carga.
      try {
        const precios = await fetch(PRECIOS, { cache: 'no-cache' });
        if (precios.ok) await (await caches.open(CACHE_DATOS)).put(PRECIOS, precios);
      } catch {
        /* sin precios en caché todavía */
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      const nombres = await caches.keys();
      await Promise.all(
        nombres.filter((n) => n.startsWith(PREFIJO) && !CACHES_ACTUALES.includes(n)).map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

// La app avisa de los recursos que ya cargó antes de que el SW tomara el control.
self.addEventListener('message', (evento) => {
  const datos = evento.data;
  if (!datos || datos.tipo !== 'cachear' || !Array.isArray(datos.urls)) return;
  evento.waitUntil(
    (async () => {
      for (const u of datos.urls) {
        if (typeof u !== 'string' || !URL.canParse(u)) continue;
        const dir = new URL(u);
        const nombre = esFuente(dir) ? CACHE_FUENTES : esRecursoEstatico(dir) ? CACHE_APP : null;
        if (!nombre) continue;
        const cache = await caches.open(nombre);
        if (await cache.match(u, { ignoreVary: true })) continue;
        try {
          const r = await fetch(u);
          if (r.ok) await cache.put(u, r);
        } catch {
          /* se intentará en la próxima carga */
        }
      }
    })(),
  );
});

self.addEventListener('fetch', (evento) => {
  const peticion = evento.request;
  if (peticion.method !== 'GET') return;
  const dir = new URL(peticion.url);

  if (esFuente(dir)) {
    evento.respondWith(primeroCache(peticion, CACHE_FUENTES));
    return;
  }
  if (!peticion.url.startsWith(BASE)) return;

  if (peticion.mode === 'navigate') {
    evento.respondWith(primeroRed(peticion, CACHE_APP, INICIO, true));
  } else if (dir.href.split('?')[0] === PRECIOS) {
    evento.respondWith(primeroRed(peticion, CACHE_DATOS, PRECIOS, false));
  } else if (esRecursoEstatico(dir)) {
    evento.respondWith(primeroCache(peticion, CACHE_APP));
  }
});

function esFuente(dir) {
  return dir.origin === 'https://fonts.googleapis.com' || dir.origin === 'https://fonts.gstatic.com';
}

function esRecursoEstatico(dir) {
  return dir.href.startsWith(url('assets/')) || dir.href.startsWith(url('icons/')) || dir.href === url('manifest.webmanifest');
}

/** Rutas de /assets/ que enlaza index.html (scripts, CSS, modulepreload). */
function recursosDe(html) {
  const encontrados = new Set();
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const u = new URL(m[1], BASE);
    if (u.href.startsWith(url('assets/'))) encontrados.add(u.href);
  }
  return [...encontrados];
}

/**
 * Primero la red; guarda la respuesta en caché. Si la red falla (o tarda más de
 * ESPERA_RED_MS y hay copia), responde con la copia guardada.
 */
async function primeroRed(peticion, nombreCache, clave, esNavegacion) {
  const cache = await caches.open(nombreCache);
  // En la navegación solo se guarda la página principal (no otras rutas del ámbito).
  const sinQuery = peticion.url.split('?')[0];
  const guardar = !esNavegacion || sinQuery === INICIO || sinQuery === url('index.html');
  const red = fetch(peticion).then(async (r) => {
    if (r.ok && guardar) await cache.put(clave, r.clone());
    return r;
  });
  const copia = await cache.match(clave, { ignoreVary: true });
  try {
    if (!copia) return await red;
    const tiempo = new Promise((ok) => setTimeout(() => ok(null), ESPERA_RED_MS));
    const r = await Promise.race([red, tiempo]);
    // Si la red tarda o responde con error (404, 500…) y hay copia, mejor la copia.
    if (r && r.ok) return r;
    red.catch(() => {});
    return copia;
  } catch (e) {
    if (copia) return copia;
    if (esNavegacion) {
      return new Response('<!doctype html><meta charset="utf-8"><title>Sin conexión</title><p style="font-family:system-ui;padding:2em">Sin conexión. Abre la app con internet una vez para poder usarla sin red.</p>', {
        status: 503,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
    throw e;
  }
}

/** Primero la caché; si no está, la red (y se guarda). */
async function primeroCache(peticion, nombreCache) {
  const cache = await caches.open(nombreCache);
  // ignoreVary: algunos servidores mandan «Vary: Origin» y los <script crossorigin>
  // llevan cabecera Origin; sin esto la copia guardada no se encontraría.
  const guardada = await cache.match(peticion, { ignoreVary: true });
  if (guardada) return guardada;
  const r = await fetch(peticion);
  if (r.ok || r.type === 'opaque') await cache.put(peticion, r.clone());
  return r;
}
