import { defineConfig } from 'vite';
// Fontes ficam em arquivo próprio: a CSP não aceita fonte embutida.
export default defineConfig({ base: './', build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 } });
