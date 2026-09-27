import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // '/src' es relativo a la raíz del proyecto: evita depender de los tipos de Node en el tsconfig del navegador.
    alias: { '@': '/src' },
  },
  build: {
    // Las fuentes nunca en línea: la CSP de producción sólo permite font-src 'self' (infra/Caddyfile), y
    // Vite convertiría en data: los subconjuntos de menos de 4 KB.
    assetsInlineLimit: (archivo) => (/\.woff2?$/.test(archivo) ? false : undefined),
  },
  server: {
    port: 5173,
    strictPort: true,
    // Mismo origen que en producción (ADR-005): la cookie de refresh viaja sin CORS.
    proxy: { '/api': 'http://localhost:3000' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
