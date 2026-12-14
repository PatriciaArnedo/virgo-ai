import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Only this server-side config reads PORT; secrets never enter client code.
  const env = loadEnv(mode, process.cwd(), 'PORT');
  return {
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      proxy: { '/api': `http://127.0.0.1:${process.env.PORT ?? env.PORT ?? 3001}` },
    },
  };
});
