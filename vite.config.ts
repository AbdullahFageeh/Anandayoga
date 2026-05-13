import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
const frontendHost = '127.0.0.1'
const frontendPort = 4173

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: frontendHost,
    port: frontendPort,
    strictPort: true,
  },
  preview: {
    host: frontendHost,
    port: frontendPort,
    strictPort: true,
  },
})
