import { defineConfig } from 'vitest/config';

// Testes contra o PostgreSQL real (pnpm infra:up + pnpm db:deploy antes).
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    include: ['test/**/*.db.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
