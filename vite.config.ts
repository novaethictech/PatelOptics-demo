import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  base: process.env.DEMO_BASE || '/',
  server: { host: '127.0.0.1', port: 5175, strictPort: true },
  preview: { host: '127.0.0.1', port: 4175, strictPort: true },
  plugins: [react(), tailwindcss()],
  build: { rollupOptions: { output: { manualChunks(id) {
    if (id.includes('exceljs')) return 'excel-export';
    if (id.includes('jspdf')) return 'pdf-export';
    if (id.includes('recharts')) return 'charts';
  } } } }
});
