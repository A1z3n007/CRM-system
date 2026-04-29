import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const extraHosts = env.VITE_ALLOWED_HOSTS
    ? env.VITE_ALLOWED_HOSTS.split(',').map((host) => host.trim()).filter(Boolean)
    : []
  const allowedHosts = ['.ngrok-free.app', ...extraHosts]
  const backendTarget = env.VITE_BACKEND_URL || 'http://127.0.0.1:8000'
  const proxyConfig = {
    '/api': {
      target: backendTarget,
      changeOrigin: true,
    },
  }

  return {
    plugins: [react()],
    server: {
      host: true,
      port: Number(env.VITE_PORT || 5173),
      allowedHosts,
      proxy: proxyConfig,
    },
    preview: {
      host: true,
      port: Number(env.VITE_PREVIEW_PORT || 4173),
      allowedHosts,
      proxy: proxyConfig,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('recharts')) {
                return 'vendor_recharts'
              }
              if (id.includes('react-router')) {
                return 'vendor_router'
              }
            }
          },
        },
      },
    },
  }
})
