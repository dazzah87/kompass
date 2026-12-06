import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { APP_NAME, APP_VERSION } from './shared/app.ts';
import { gitInfo } from './server/git.ts';

// index.html nutzt %VITE_APP_NAME%
process.env.VITE_APP_NAME = APP_NAME;

const API_PORT = process.env.PORT ?? '8787';

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION), __APP_GIT__: JSON.stringify(gitInfo()) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'icon.svg'],
      manifest: {
        name: `${APP_NAME} – Familien-Dashboard`,
        short_name: APP_NAME,
        lang: 'de',
        display: 'standalone',
        orientation: 'any',
        background_color: '#17414a',
        theme_color: '#17414a',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        // API-Aufrufe nie aus dem Cache bedienen, nur die App-Huelle.
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [],
        // App-Huelle inkl. Schrift (Nunito) fuer den Offline-Betrieb merken
        globPatterns: ['**/*.{js,wasm,css,html,woff2}'],
        // Erinnerungen: Push empfangen und anzeigen (public/push-sw.js)
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  server: {
    host: true,
    port: 5173,
    proxy: { '/api': `http://localhost:${API_PORT}` },
  },
  build: { outDir: 'dist', sourcemap: true },
});
