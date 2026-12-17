import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// /api calls are proxied to your Express server while developing
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:5000' } },
})
