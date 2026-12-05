// Registro del service worker (public/sw.js). Solo en producción: en desarrollo
// (npm run dev) estorbaría al recargar en caliente.
export function registrarPWA(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    // Ruta relativa: vale igual en / que en /App/ (GitHub Pages).
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((registro) => {
        // Las PWA de iOS se quedan abiertas mucho tiempo: busca versiones nuevas al volver.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') registro.update().catch(() => {});
        });
        return navigator.serviceWorker.ready;
      })
      .then((registro) => {
        // Lo cargado antes de que el SW tomara el control (p. ej. trozos de código
        // cargados bajo demanda) se manda a la caché para poder abrir la app sin red.
        // El SW decide qué guarda (solo /assets/, iconos y fuentes).
        const urls = performance.getEntriesByType('resource').map((e) => e.name);
        registro.active?.postMessage({ tipo: 'cachear', urls });
      })
      .catch((e: unknown) => console.warn('No se pudo registrar el service worker', e));
  });
}
