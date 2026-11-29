import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // listen on 0.0.0.0 so it works inside a container
    port: 5173,
    // Hosts allowed to reach the dev server (Vite blocks others as a
    // DNS-rebinding protection). Add the public demo domain.
    allowedHosts: ['resqnet.space', '.resqnet.space'],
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
    },
  },
})
