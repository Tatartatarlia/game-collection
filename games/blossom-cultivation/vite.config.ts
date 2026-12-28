import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages 项目页通常挂在 /仓库名/ 下。相对路径 base 可同时适配项目页与本地预览。
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 43127,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 43128,
    strictPort: true,
  },
})
