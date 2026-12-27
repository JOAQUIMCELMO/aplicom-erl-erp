import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const baseEntry = fileURLToPath(
  new URL('../../aplicom/src/index.ts', import.meta.url),
);

export default defineConfig({
  resolve: {
    alias: { '@aplicom/base': baseEntry },
  },
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.ts'],
    fileParallelism: false,
    hookTimeout: 60_000,
    testTimeout: 60_000,
  },
});
