// Registro del service worker (public/sw.js) y aviso de versión nueva. Solo en producción:
// en desarrollo (npm run dev) estorbaría a la recarga en caliente.
//
// Cuando se publica una versión nueva del código, el SW nuevo se instala (precachea todo) y
// espera. Se aplica, recargando la página:
// - al llamar a `aplicarActualizacion()` (p. ej. desde un aviso «Nueva versión · Actualizar»), o
// - sola, cuando la app pasa a segundo plano: así el usuario no ve la recarga. El estado está
//   guardado en localStorage, así que no se pierde nada.

const COMPROBAR_CADA_MS = 10 * 60 * 1000;

let esperando: ServiceWorker | null = null;
let recargar = false;
const oyentes = new Set<() => void>();

/** ¿Hay una versión nueva lista para aplicarse? */
export function hayActualizacion(): boolean {
  return esperando !== null;
}

/** Avisa cuando hay una versión nueva (compatible con useSyncExternalStore). */
export function suscribirActualizacion(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

/** Activa la versión nueva y recarga la app. */
export function aplicarActualizacion(): void {
  if (!esperando) return;
  recargar = true;
  esperando.postMessage({ tipo: 'activar' });
}

function marcarEsperando(sw: ServiceWorker) {
  if (esperando === sw) return;
  esperando = sw;
  oyentes.forEach((o) => o());
}

const URL_SW = './sw.js';

interface PoliticaTT {
  createScriptURL(url: string): unknown;
}

/**
 * La CSP exige Trusted Types (`require-trusted-types-for 'script'`), y register() es uno de los
 * puntos que los piden. La única política permitida (`trusted-types sw`) solo deja pasar la
 * URL del service worker. Sin Trusted Types en el navegador, se usa la URL tal cual.
 */
function urlServiceWorker(): string {
  const tt = (globalThis as { trustedTypes?: { createPolicy(nombre: string, reglas: { createScriptURL(u: string): string }): PoliticaTT } }).trustedTypes;
  if (!tt) return URL_SW;
  const politica = tt.createPolicy('sw', {
    createScriptURL(u) {
      if (u !== URL_SW) throw new TypeError(`URL de script no permitida: ${u}`);
      return u;
    },
  });
  // TrustedScriptURL: register() la acepta igual que un texto.
  return politica.createScriptURL(URL_SW) as string;
}

export function registrarPWA(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;

  // Primera instalación: no hay controlador y no hay que recargar nada.
  const habiaControlador = !!sw.controller;
  sw.addEventListener('controllerchange', () => {
    if (!habiaControlador || !(recargar || document.hidden)) return;
    recargar = false;
    location.reload();
  });

  const iniciar = () => {
    // Ruta relativa: vale igual en / que en /App/ (GitHub Pages).
    // updateViaCache 'none': busca sw.js nuevo sin pasar por la caché HTTP.
    Promise.resolve()
      .then(() => sw.register(urlServiceWorker(), { scope: './', updateViaCache: 'none' }))
      .then((registro) => {
        if (!registro) return; // registro bloqueado (p. ej. por el navegador de pruebas)
        const vigilar = (nuevo: ServiceWorker | null) => {
          if (!nuevo) return;
          const comprobar = () => {
            if (nuevo.state === 'installed' && sw.controller) marcarEsperando(nuevo);
          };
          comprobar();
          nuevo.addEventListener('statechange', comprobar);
        };
        vigilar(registro.waiting);
        registro.addEventListener('updatefound', () => vigilar(registro.installing));

        // Las PWA de iOS se quedan abiertas mucho tiempo: busca versiones nuevas al volver
        // (como mucho cada 10 min) y aplica la que espere al irse a segundo plano.
        let ultima = Date.now();
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) {
            aplicarActualizacion();
          } else if (Date.now() - ultima > COMPROBAR_CADA_MS) {
            ultima = Date.now();
            registro.update().catch(() => {});
          }
        });
      })
      .catch((e: unknown) => console.warn('No se pudo registrar el service worker', e));
  };

  if (document.readyState === 'complete') iniciar();
  else window.addEventListener('load', iniciar, { once: true });
}
