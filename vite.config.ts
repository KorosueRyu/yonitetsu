import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { devTaggerPlugin } from './scripts/devTaggerPlugin.mjs'

export default defineConfig({
  plugins: [react(), devTaggerPlugin()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/ogp': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
