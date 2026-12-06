import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import { VitePWA } from 'vite-plugin-pwa'

// Placeholder name until the real one is chosen (ROADMAP 0.1 n). Used for the manifest, the page title and the page heading.
const APP_NAME = 'App'
const DESCRIPTION = 'Habits, money, to-dos and notes. Works offline.'

export default defineConfig({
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
