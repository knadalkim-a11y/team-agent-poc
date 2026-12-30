import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.EES_WORKFLOW_SHA': JSON.stringify(process.env.GITHUB_SHA || ''),
  },
  publicDir: false,
  envDir: false,
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: { '/api': { target: 'http://127.0.0.1:8080', changeOrigin: false } },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        // Coalesce small shared modules without maintaining a list of file paths for each screen.
        experimentalMinChunkSize: 12 * 1024,
        manualChunks(id) {
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
          // Sharing a single icon bundle avoids a request per icon on a cold route.
          if (id.includes('/node_modules/lucide-react/')) return 'icons'
        },
      },
    },
  },
})
