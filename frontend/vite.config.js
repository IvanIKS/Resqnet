import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // listen on 0.0.0.0 so it works inside a container
    port: 5173,
    // Proxy API calls to the FastAPI backend during development.
    // Inside Docker this points at the backend service (see docker-compose).
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
      },
      '/auth': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
      },
      // Disaster routes are mounted at the root, not under /api. This prefix
      // also covers /disasterArea (string prefix match).
      '/disaster': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
      },
      // Standalone FloodLab Rapid scenario service. '/flood/api/...' -> '/api/...'.
      '/flood': {
        target: process.env.VITE_FLOOD_TARGET || 'http://localhost:8001',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/flood/, ''),
      },
    },
  },
})
