import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_AD_FRAME_ORIGIN': JSON.stringify(process.env.DEPLOY_URL || ''),
  },
  build: {
    rollupOptions: { input: { app: 'index.html', native: 'native-ad.html' } },
  },
})
