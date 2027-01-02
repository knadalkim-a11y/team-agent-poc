import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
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
        // Keep the PDF module worker inside the existing Windows and updater asset contract.
        assetFileNames(asset) {
          return asset.names.includes('pdf.worker.min.mjs')
            ? 'assets/pdf-worker-[hash].js'
            : 'assets/[name]-[hash][extname]'
        },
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
