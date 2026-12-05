import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// base './' para que funcione igual en GitHub Pages (/App/) que en local.
export default defineConfig({
  base: './',
  plugins: [react()],
  test: { environment: 'node' },
});
