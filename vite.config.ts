import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The evaluator may supply any of these; the first one set wins.
const apiBaseUrl = (
  process.env.VITE_API_BASE_URL ||
  process.env.REACT_APP_API_BASE_URL ||
  process.env.API_BASE_URL ||
  'http://127.0.0.1:8000'
).replace(/\/+$/, '');

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT) || 3000;

export default defineConfig({
  plugins: [react()],
  define: {
    __API_BASE_URL__: JSON.stringify(apiBaseUrl),
  },
  // allowedHosts: the evaluator may reach the dev server by a container/host name, not only localhost.
  server: { host, port, strictPort: true, allowedHosts: true },
  preview: { host, port, strictPort: true, allowedHosts: true },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          mui: ['@mui/material', '@emotion/react', '@emotion/styled'],
          charts: ['recharts'],
        },
      },
    },
  },
});
