import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.PAGES ? '/roguelike-salles/' : '/',
  server: { host: '127.0.0.1', port: 5180, strictPort: true },
  preview: { host: '127.0.0.1', port: 5181, strictPort: true },
});
