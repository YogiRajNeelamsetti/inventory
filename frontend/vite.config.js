import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  preview: { proxy: process.env.PREVIEW_API_TARGET ? { '/api': process.env.PREVIEW_API_TARGET } : undefined },
  server: {
    port: 3000
  }
})
