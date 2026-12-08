// Genera los iconos PNG de la app (public/icons/) a partir de un SVG propio.
// Uso: npm run iconos   (necesita Playwright con Chromium disponible)
//
// Diseño minimalista: una mancuerna en diagonal, en blanco sobre azul.

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const AZUL = '#2A4BD7';
const BLANCO = '#FFFFFF';
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const carpeta = join(raiz, 'public', 'icons');

// Dibujo en un lienzo de 512×512, centrado en (256, 256): una mancuerna en diagonal.
const dibujo = `
  <g transform="translate(256 256) scale(1.12) rotate(-45) translate(-256 -256)" fill="${BLANCO}">
    <rect x="186" y="240" width="140" height="32" rx="16"/>
    <rect x="122" y="176" width="60" height="160" rx="30"/>
    <rect x="330" y="176" width="60" height="160" rx="30"/>
  </g>
`;

/** SVG completo. `escala` reduce el dibujo (para la zona segura de los maskable). */
export function svg({ escala = 1, redondeado = false } = {}) {
  const t = `translate(256 256) scale(${escala}) translate(-256 -256)`;
  const fondo = redondeado
    ? `<rect width="512" height="512" rx="112" fill="${AZUL}"/>`
    : `<rect width="512" height="512" fill="${AZUL}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${fondo}<g transform="${t}">${dibujo}</g></svg>`;
}

const ICONOS = [
  // iOS redondea las esquinas por su cuenta: fondo completo y sin transparencia.
  { archivo: 'apple-touch-icon.png', tam: 180, escala: 0.86 },
  { archivo: 'icon-192.png', tam: 192, escala: 0.9, redondeado: true },
  { archivo: 'icon-512.png', tam: 512, escala: 0.9, redondeado: true },
  // Maskable: el contenido dentro del círculo central del 80 % (zona segura).
  { archivo: 'icon-512-maskable.png', tam: 512, escala: 0.76 },
];

async function main() {
  await mkdir(carpeta, { recursive: true });
  await writeFile(join(carpeta, 'icon.svg'), svg({ escala: 0.9, redondeado: true }) + '\n');
  const navegador = await chromium.launch();
  try {
    const pagina = await navegador.newPage();
    for (const { archivo, tam, escala, redondeado } of ICONOS) {
      await pagina.setViewportSize({ width: tam, height: tam });
      const codigo = svg({ escala, redondeado }).replace('width="512" height="512"', `width="${tam}" height="${tam}"`);
      await pagina.setContent(
        `<!doctype html><html><body style="margin:0;background:transparent">${codigo}</body></html>`,
      );
      await pagina.screenshot({
        path: join(carpeta, archivo),
        omitBackground: true,
        clip: { x: 0, y: 0, width: tam, height: tam },
      });
      console.log(`Escrito public/icons/${archivo} (${tam}×${tam})`);
    }
  } finally {
    await navegador.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
