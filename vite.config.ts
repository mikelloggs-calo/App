import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { POLITICA_REFERER, politicaCSP } from './src/lib/seguridad.ts';

/** Límite del JS inicial (gzip) que se descarga al abrir la app. Si se supera, el build falla. */
const LIMITE_JS_INICIAL_KB = 120;
/** Límite del CSS inicial (gzip). */
const LIMITE_CSS_INICIAL_KB = 25;

/**
 * Seguridad: inserta la Content-Security-Policy en index.html, solo en el build (en desarrollo
 * Vite usa scripts y estilos en línea para la recarga en caliente).
 */
function csp(): Plugin {
  return {
    name: 'app:csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!html.includes(`content="${POLITICA_REFERER}"`)) throw new Error('index.html debe llevar <meta name="referrer">');
        if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html) || /<style[\s>]/i.test(html) || /\sstyle="/i.test(html)) {
          throw new Error('index.html lleva scripts o estilos en línea: la CSP los bloquearía');
        }
        // Justo después de <meta charset>, antes de cualquier recurso.
        const charset = /<meta charset="utf-8"\s*\/?>/i;
        if (!charset.test(html)) throw new Error('index.html debe empezar el <head> con <meta charset="utf-8">');
        return html.replace(charset, (m) => `${m}\n    <meta http-equiv="Content-Security-Policy" content="${politicaCSP()}" />`);
      },
    },
  };
}

/**
 * Service worker: escribe en dist/sw.js la lista de archivos del build (para precachearlos y
 * poder abrir cualquier pantalla sin conexión) y su huella. Así el SW cambia, y se actualiza,
 * solo cuando cambia el código; los precios diarios no lo tocan.
 */
function serviceWorker(): Plugin {
  let archivos: string[] = [];
  return {
    name: 'app:service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      archivos = Object.keys(bundle)
        .filter((f) => f.startsWith('assets/') && !f.endsWith('.map'))
        .sort();
    },
    writeBundle: {
      order: 'post',
      handler(opciones) {
        const ruta = join(opciones.dir!, 'sw.js');
        const fuente = readFileSync(ruta, 'utf8');
        const huella = createHash('sha256').update(fuente).update(archivos.join('\n')).digest('hex').slice(0, 12);
        const marcas = [/const ARCHIVOS = \[\];/, /const BUILD = 'dev';/];
        if (!marcas.every((m) => m.test(fuente))) throw new Error('public/sw.js: no se encuentran ARCHIVOS o BUILD para rellenarlos');
        writeFileSync(
          ruta,
          fuente.replace(marcas[0], `const ARCHIVOS = ${JSON.stringify(archivos)};`).replace(marcas[1], `const BUILD = '${huella}';`),
        );
      },
    },
  };
}

/**
 * Rendimiento: mide el JS y el CSS que se descargan al abrir la app (el chunk de entrada y sus
 * imports estáticos; no las pantallas con lazy()) y hace fallar el build si superan el límite.
 */
function tamano(): Plugin {
  return {
    name: 'app:tamano',
    apply: 'build',
    generateBundle(_, bundle) {
      const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
      const entrada = chunks.find((c) => c.isEntry);
      if (!entrada) return;
      const iniciales = new Set<string>();
      const pendientes = [entrada.fileName];
      while (pendientes.length) {
        const f = pendientes.pop()!;
        if (iniciales.has(f)) continue;
        iniciales.add(f);
        const c = bundle[f];
        if (c?.type === 'chunk') pendientes.push(...c.imports);
      }
      const gzip = (texto: string | Uint8Array) => gzipSync(texto, { level: 9 }).length / 1024;
      let js = 0;
      const css = new Set<string>();
      for (const f of iniciales) {
        const c = bundle[f];
        if (c?.type !== 'chunk') continue;
        js += gzip(c.code);
        for (const h of c.viteMetadata?.importedCss ?? []) css.add(h);
      }
      let kbCss = 0;
      for (const f of css) {
        const a = bundle[f];
        if (a?.type === 'asset') kbCss += gzip(a.source);
      }
      const mensaje = `JS inicial ${js.toFixed(1)} kB gzip (límite ${LIMITE_JS_INICIAL_KB}) · CSS inicial ${kbCss.toFixed(1)} kB gzip (límite ${LIMITE_CSS_INICIAL_KB}) · ${iniciales.size} chunk(s)`;
      if (js > LIMITE_JS_INICIAL_KB || kbCss > LIMITE_CSS_INICIAL_KB) this.error(`Tamaño inicial excesivo: ${mensaje}`);
      console.log(`\n  ${mensaje}\n`);
    },
  };
}

// base './' para que funcione igual en GitHub Pages (/App/) que en local.
export default defineConfig({
  base: './',
  plugins: [react(), csp(), serviceWorker(), tamano()],
  build: {
    // iPhone con iOS 16 o posterior: sin transformar sintaxis moderna, código más pequeño.
    target: ['es2022', 'safari16'],
    cssTarget: ['safari16'],
    sourcemap: false,
    // Los iconos y el CSS pequeños no se incrustan como data: (la CSP y la caché lo agradecen).
    assetsInlineLimit: 0,
    reportCompressedSize: true,
    rolldownOptions: {
      output: {
        // React aparte: cambia poco, así que la caché lo conserva entre versiones de la app.
        codeSplitting: {
          groups: [{ name: 'react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/ }],
        },
      },
    },
  },
  test: { environment: 'node' },
});
