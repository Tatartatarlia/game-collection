import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative base keeps asset paths working on GitHub Pages project sites.
export default defineConfig({
  plugins: [react()],
  base: './',
})
