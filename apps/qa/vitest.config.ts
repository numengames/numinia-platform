import { defineConfig } from 'vitest/config';

// Same bar as every Numinia Worker: per file, 100 % lines, functions and
// statements and 95 % branches.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: [['text', { skipFull: false }], 'lcov'],
      include: ['src/**/*.ts'],
      thresholds: {
        'src/**': { perFile: true, statements: 100, lines: 100, functions: 100, branches: 95 },
      },
    },
  },
});
