import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// /api goes to the AI service (backend/) during development. Without it, the app falls back to built-in numbers.
const AI = process.env.HAWAK_AI_URL || 'http://127.0.0.1:8000';

export default defineConfig({
  // GitHub Pages serves the site under /<repository>/; set BASE_PATH=/hawak/ for that build.
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    fs: { allow: ['..'] },               // the demo building lives in ../shared
    proxy: { '/api': { target: AI, changeOrigin: true } },
  },
  preview: { proxy: { '/api': { target: AI, changeOrigin: true } } },
});
