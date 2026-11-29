import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  server: {
    host: '127.0.0.1',
    port: 5175,
  },
  // Nenhuma configuração de CSS de diretórios superiores entra no aplicativo.
  css: {
    postcss: { plugins: [] },
  },
  test: {
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    // E2E faz parte da suíte padrão: não existe variável de exclusão.
    include: ['tests/**/*.test.ts'],
  },
});
