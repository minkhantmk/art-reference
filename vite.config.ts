import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' keeps every asset path relative, so the same build works under
// GitHub Pages' /art-reference/ path, at any host's root, or opened locally.
// See docs/adr/0001-static-site-no-backend.md.
export default defineConfig({
  base: './',
  plugins: [react()],
})
