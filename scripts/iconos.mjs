// Genera los iconos PNG de la app (public/icons/) a partir de un SVG propio.
// Uso: npm run iconos   (necesita Playwright con Chromium disponible)
//
// Diseño: una mancuerna sobre una cesta de la compra con una hoja, en blanco sobre azul.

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

// Dibujo en un lienzo de 512×512, centrado en (256, 256).
const dibujo = `
  <g fill="${BLANCO}">
    <!-- Mancuerna -->
    <rect x="164" y="150" width="184" height="22" rx="8"/>
    <rect x="128" y="112" width="34" height="98" rx="12"/>
    <rect x="164" y="128" width="24" height="66" rx="9"/>
    <rect x="350" y="112" width="34" height="98" rx="12"/>
    <rect x="324" y="128" width="24" height="66" rx="9"/>
    <!-- Borde de la cesta -->
    <rect x="104" y="238" width="304" height="32" rx="12"/>
    <!-- Cesta -->
    <path d="M128 282 H384 L360 392 Q356 404 344 404 H168 Q156 404 152 392 Z"/>
  </g>
  <g stroke="${AZUL}" stroke-width="14" stroke-linecap="round">
    <line x1="196" y1="304" x2="204" y2="380"/>
    <line x1="256" y1="304" x2="256" y2="380"/>
    <line x1="316" y1="304" x2="308" y2="380"/>
  </g>
  <!-- Hoja que asoma de la cesta -->
  <path fill="${BLANCO}" d="M392 236 C 392 202 418 182 456 180 C 456 216 432 236 392 236 Z"/>
  <path fill="none" stroke="${AZUL}" stroke-width="6" stroke-linecap="round" d="M400 228 L440 192"/>
`;

/** SVG completo. `escala` reduce el dibujo (para la zona segura de los maskable). */
export function svg({ escala = 1, redondeado = false } = {}) {
  // El dibujo ocupa x 104–456: se desplaza 24 px a la izquierda para centrarlo.
  const t = `translate(256 256) scale(${escala}) translate(-280 -256)`;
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
