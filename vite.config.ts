import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // The main bundle is ~550 kB (160 kB gzipped), mostly React and supabase-js; Graphs loads separately.
    chunkSizeWarningLimit: 700,
  },
})
