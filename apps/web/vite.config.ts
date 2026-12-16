import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// The web app is compile-only: `vite build` emits static files into dist/,
// which the server (apps/server) serves. There is no Vite dev server.
// PWA: `registerType: 'prompt'` keeps a new service worker waiting until the
// user confirms the update in the (non-dismissable) update dialog.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      // The SPA navigation fallback must not swallow server routes:
      // /auth/login|callback|logout are server endpoints (OIDC flow) and
      // /trpc must always reach the network, otherwise the SW serves the
      // cached app for them and the login redirect loops forever.
      workbox: {
        navigateFallbackDenylist: [/^\/auth(\/|$)/, /^\/trpc(\/|$)/],
      },
      includeAssets: ['pwa-192x192.png', 'pwa-512x512.png', 'maskable-512x512.png'],
      manifest: {
        name: '@aminnairi/launcher',
        short_name: 'launcher',
        description: 'A mobile-style launcher for your apps.',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        background_color: '#0f172a',
        theme_color: '#2563eb',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
});
