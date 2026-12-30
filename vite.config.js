import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import react from '@vitejs/plugin-react'
import vueDevTools from 'vite-plugin-vue-devtools'
import smileScope from './build/postcssSmileScope.js'
import smileFontFloor from './build/postcssSmileFontFloor.js'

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
  css: {
    postcss: {
      // Scope every module stylesheet to its root (.smile-module-<name>) so it
      // cannot reach the hub side menu or other views.
      // smileFontFloor: no font size below 12 px anywhere except the PDF export.
      plugins: [smileScope(), smileFontFloor()],
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
    // One React for the whole app. src/modules/pronator can have its own
    // node_modules (installed to run that module's tests); without this its
    // files load a second React copy and hooks fail (blank Arm page).
    dedupe: ['react', 'react-dom'],
  },
  // GitHub Pages serves from /smile-wrapper/; the AWS workflow sets BASE_PATH=/ for CloudFront.
  base: command === 'serve' ? '/' : (process.env.BASE_PATH ?? '/smile-wrapper/'),
}))
