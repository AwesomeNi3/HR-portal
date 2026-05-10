import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import federation from '@originjs/vite-plugin-federation'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    base: env.VITE_BASE_URL || '/',
    plugins: [
      react(),
      federation({
        name: 'leaveManagement',
        filename: 'remoteEntry.js',
        exposes: {
          './App': './src/App',
        },
        shared: {
          react: { requiredVersion: false },
          'react-dom': { requiredVersion: false },
          'react/jsx-runtime': { requiredVersion: false },
        },
      }),
    ],
    server: {
      port: 5001,
      cors: true,
    },
    preview: {
      port: 5001,
      cors: true,
    },
    build: {
      target: 'esnext',
      minify: false,
    },
  }
})
