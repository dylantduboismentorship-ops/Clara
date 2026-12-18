import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Same doctor & pharmacy lookup proxy Netlify uses in production (netlify.toml)
    proxy: {
      '/api/npi': {
        target: 'https://npiregistry.cms.hhs.gov',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/npi/, '/api/'),
      },
    },
  },
})
