import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The browser refuses any request except to the family plan, so nothing in the
// app can quietly start depending on a service that is blocked in China.
const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
  "font-src 'self'; connect-src 'self' https://*.supabase.co" + (process.env.VITE_TEST_SERVER ? ' http://localhost:*' : '') + "; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'";

const selfOnly: Plugin = {
  name: 'self-only-csp',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
};

// An iPhone icon opens the address it was made from only when the page has no
// manifest. That address holds the invite, so the manifest is added later, in
// main.tsx, and only on other phones.
const noManifestLink: Plugin = { name: 'no-manifest-link', apply: 'build', enforce: 'post', transformIndexHtml: { order: 'post', handler: (html) => html.replace(/\s*<link rel="manifest"[^>]*>/, '') } };

export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    root: 'web',
    publicDir: '../public',
    base: './',
    define: { __PREVIEW_TRIP__: JSON.stringify(single && process.env.PREVIEW_TRIP ? readFileSync(process.env.PREVIEW_TRIP, 'utf8') : '') },
    build: { target: ['safari16.4', 'chrome111'], outDir: single ? '../dist-single' : '../docs', emptyOutDir: true },
    plugins: [
      react(),
      ...(single ? [viteSingleFile()] : [selfOnly]),
      VitePWA({
        disable: single,
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], navigateFallback: 'index.html', cleanupOutdatedCaches: true },
        manifest: {
          id: './', start_url: './', scope: './',
          name: 'Trip Companion', short_name: 'Trip',
          description: 'Your travel plans, offline.',
          display: 'standalone', orientation: 'portrait',
          background_color: '#F8F7F4', theme_color: '#F8F7F4',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
      }),
      noManifestLink,
    ],
  };
});
