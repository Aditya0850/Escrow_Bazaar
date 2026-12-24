import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      reportsDirectory: './coverage',
      exclude: [
        'node_modules/**',
        'dist/**',
        'src/**/*.test.ts',
        'src/**/*.d.ts',
        'prisma/**',
        'src/generated/**',
      ],
      thresholds: {
        statements: 80,
        branches: 80,
        functions: 80,
        lines: 80,
      },
    },
    setupFiles: ['./src/test/setup.ts'],
    testTimeout: 10000,
    pool: 'threads',
    poolOptions: {
      threads: {
        singleThread: true,
      },
    },
  },
  resolve: {
    alias: {
      '@escrow-pigeon/shared': path.resolve(__dirname, '../../packages/shared/src'),
      '@escrow-pigeon/ui': path.resolve(__dirname, '../../packages/ui/src'),
      '@escrow-pigeon/config': path.resolve(__dirname, '../../packages/config'),
      '@prisma/client': path.resolve(__dirname, './src/generated/prisma'),
    },
  },
});