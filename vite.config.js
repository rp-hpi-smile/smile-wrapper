import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import react from '@vitejs/plugin-react'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [
    vue(),
    vueJsx(),
    // React plugin for processing the pronator module's TSX/JSX source
    react({
      include: /src\/modules\/pronator\/src\/.*\.[jt]sx?$/,
    }),
    vueDevTools(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // GitHub Pages serves from /smile-wrapper/; the AWS workflow sets BASE_PATH=/ for CloudFront.
  base: command === 'serve' ? '/' : (process.env.BASE_PATH ?? '/smile-wrapper/'),
}))
