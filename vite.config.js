import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    tailwindcss()
  ],
  build: {
    target: ['es2020', 'chrome80', 'safari14', 'firefox80'],
    cssTarget: ['chrome80', 'safari14', 'firefox80']
  }
})
