import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const caminho = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: caminho('./web'),
  envDir: false, // o Vite nunca lê o .env, então o token não entra no bundle
  plugins: [react()],
  build: { outDir: caminho('./dist'), emptyOutDir: true },
  server: {
    fs: { allow: [caminho('./web'), caminho('./node_modules')] },
  },
});
