import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Dev server stays at '/', production build uses the GitHub Pages project path.
export default defineConfig(({ command }) => ({
  base: process.env.VITE_BASE ?? (command === 'build' ? '/woogles-score-trainer/' : '/'),
  plugins: [react()],
}))
