/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png', 'runner.html'],
      manifest: {
        name: 'Java Interview Arena',
        short_name: 'Arena',
        description: 'AI-powered interview preparation for Java and Spring Boot backend engineers.',
        theme_color: '#18181b',
        background_color: '#09090b',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Offline shell only: API responses are never cached by the service worker.
        // Offline shell only. AI calls (openrouter.ai) and the CheerpJ runtime are never cached by the SW.
        navigateFallback: 'index.html',
        // Precache the app shell; page chunks and heavy libraries (Monaco, Mermaid, pdf.js) are cached on first use.
        globPatterns: ['**/*.{css,html,svg,png}', 'assets/index-*.js'],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/assets/'),
            handler: 'CacheFirst',
            options: { cacheName: 'arena-assets', expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 60 } },
          },
        ],
      },
    }),
  ],
  server: { port: 5173 },
  worker: { format: 'es' },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    coverage: {
      provider: 'v8',
      include: ['src/engine/**', 'src/services/**', 'src/ai/**', 'src/exec/harness.ts', 'src/db/**'],
      exclude: ['src/**/*.test.*'],
      thresholds: { lines: 80 },
      reporter: ['text-summary', 'html'],
    },
  },
})
