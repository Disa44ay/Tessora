import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import { VitePWA } from 'vite-plugin-pwa'

// The app name (D37). Used for the manifest, the page title and the page heading.
const APP_NAME = 'Tessora'
const DESCRIPTION = 'Habits, money, to-dos and notes. Works offline.'

// GitHub Pages serves the site under /Tessora/ (D33). The manifest start_url, scope and id must match it (D37).
const BASE = '/Tessora/'

export default defineConfig({
  base: BASE,
  define: { __APP_NAME__: JSON.stringify(APP_NAME) },
  plugins: [
    preact(),
    {
      name: 'app-name-in-html',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) => html.replaceAll('%APP_NAME%', APP_NAME).replaceAll('%DESCRIPTION%', DESCRIPTION),
      },
    },
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: APP_NAME,
        short_name: APP_NAME,
        description: DESCRIPTION,
        id: BASE,
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.js'],
  },
})
