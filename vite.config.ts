// Configuração do Vite: o "base" precisa ser o nome do repositório para o GitHub Pages achar os arquivos.
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/recortador-brincolar-2d/',
  build: { target: 'es2022', sourcemap: false },
});
