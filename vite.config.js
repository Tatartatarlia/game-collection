import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 相对路径同时适配本地预览和 GitHub Pages 项目页 /仓库名/。
export default defineConfig({
  plugins: [react()],
  base: './',
})
