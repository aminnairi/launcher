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
        // Stable identity, independent of start_url: changing start_url
        // later must not make browsers treat the app as a different PWA
        // (duplicate installs).
        id: '/',
        name: 'Launcher',
        short_name: 'Launcher',
        description: 'A mobile-style launcher for your apps.',
        categories: ['utilities'],
        display: 'standalone',
        // Lock the installed app to portrait (primary orientation);
        // the browser UI is unaffected.
        orientation: 'portrait-primary',
        start_url: '/',
        scope: '/',
        // Long-press / right-click shortcuts on the installed app icon.
        // Each target deep-links via `?drawer=<id>`, which the app reads
        // on load (and via the launch queue when already open).
        shortcuts: [
          {
            name: 'Calculator',
            short_name: 'Calculator',
            description: 'Open the calculator',
            url: '/?drawer=calculator',
            icons: [{ src: '/icons/calculator.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Calendar',
            short_name: 'Calendar',
            description: 'Open the calendar',
            url: '/?drawer=calendar',
            icons: [{ src: '/icons/calendar.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Clocks',
            short_name: 'Clocks',
            description: 'Open the world clocks',
            url: '/?drawer=clocks',
            icons: [{ src: '/icons/clocks.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Weather',
            short_name: 'Weather',
            description: 'Open the weather',
            url: '/?drawer=weather',
            icons: [{ src: '/icons/weather.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
        // Re-launching the installed app focuses the existing window
        // instead of opening a new one (Chromium; ignored elsewhere).
        launch_handler: { client_mode: 'focus-existing' },
        background_color: '#0f172a',
        theme_color: '#2563eb',
        // Shown in the richer Android install prompt.
        screenshots: [
          {
            src: '/screenshots/mobile-home.png',
            sizes: '390x844',
            type: 'image/png',
            form_factor: 'narrow',
            label: 'Launcher home screen on mobile',
          },
          {
            src: '/screenshots/desktop.png',
            sizes: '1440x900',
            type: 'image/png',
            form_factor: 'wide',
            label: 'Launcher home screen on desktop',
          },
        ],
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
