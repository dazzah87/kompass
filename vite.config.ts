import { resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { APP_NAME, APP_VERSION } from './shared/app.ts';
import { gitInfo } from './server/git.ts';

// index.html nutzt %VITE_APP_NAME%
process.env.VITE_APP_NAME = APP_NAME;

const API_PORT = process.env.PORT ?? '8787';

/** Ältester unterstützter Browser fürs Bauen (JS und CSS) */
export const LEGACY_SAFARI_TARGET = ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'];

/** Entwicklungs-Server: echte Familiendaten (data/), Zugänge (.env, e2e/.auth) nie ausliefern – auch nicht über /@fs/ */
function guardPrivate(): Plugin {
  const root = process.cwd();
  // Vergleich ohne Groß/Klein: macOS-Dateisysteme liefern /DATA/ genauso aus wie /data/
  const blocked = [resolve(root, 'data'), resolve(root, 'e2e/.auth')].map((b) => b.toLowerCase());
  return {
    name: 'kompass-guard-private',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        let path: string;
        try { path = decodeURIComponent((req.url ?? '').split('?')[0]!); } catch { path = req.url ?? ''; }
        const file = (path.startsWith('/@fs/') ? resolve(path.slice(4)) : resolve(root, `.${path}`)).toLowerCase();
        const name = file.slice(file.lastIndexOf(sep) + 1);
        if (blocked.some((b) => file === b || file.startsWith(b + sep)) || name.startsWith('.env')) { res.statusCode = 403; res.end(); return; }
        next();
      });
    },
  };
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION), __APP_GIT__: JSON.stringify(gitInfo()) },
  plugins: [
    guardPrivate(),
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
    // Nur auf diesem Rechner erreichbar (kein host: true); data/ und .env sperrt guardPrivate()
    port: 5173,
    proxy: { '/api': `http://localhost:${API_PORT}` },
  },
  // Ausdrücklich Safari 16.4+: läuft so auch auf älteren iPads (iPadOS 16.7 = Safari 16.6).
  // Gleich dem Vite-8-Standard; festgeschrieben, damit ein Vite-Update das nicht still anhebt.
  build: { outDir: 'dist', sourcemap: true, target: LEGACY_SAFARI_TARGET },
});
