import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true
  },
  server: {
    host: '0.0.0.0',
    // Preview runs behind a sandbox hostname — allow it in dev
    allowedHosts: true,
    proxy: {
      // Browser talks to a same-origin path; the dev server forwards to the
      // PocketBase mock (or a real PocketBase via MOCK_PB_TARGET).
      '/api-pb': {
        target: process.env.MOCK_PB_TARGET || 'http://127.0.0.1:8090',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api-pb/, ''),
      },
    },
  },
})
