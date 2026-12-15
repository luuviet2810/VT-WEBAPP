import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  // Official production Supabase Edge Function API URL
  const PRODUCTION_API_URL = 'https://yagemqvxkgowmjemzxzo.supabase.co/functions/v1/vtauto-api'
  const isProdTarget = command === 'build' || mode === 'production'

  let apiUrl = process.env.VITE_API_URL || env.VITE_API_URL || ''

  if (isProdTarget) {
    // Trong mọi bản build production (kể cả build:public), nếu thiếu URL hoặc trỏ nhầm localhost
    // thì ép buộc dùng URL Supabase Edge Function chính thức (trừ khi DEV test build ép VITE_ALLOW_LOCAL_BUILD=true)
    const allowLocalBuild = process.env.VITE_ALLOW_LOCAL_BUILD === 'true'
    if (!allowLocalBuild && (!apiUrl || apiUrl.includes('localhost') || apiUrl.includes('127.0.0.1'))) {
      apiUrl = PRODUCTION_API_URL
    }
  } else {
    // Development mode (vite dev / vite --mode publicweb)
    if (!apiUrl) {
      apiUrl = 'http://localhost:3001'
    }
  }

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
    },
    define: {
      'import.meta.env.VITE_API_URL': JSON.stringify(apiUrl),
    },
  }
})


