import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: { LOG_LEVEL: 'silent' },
    coverage: {
      exclude: ['src/index.js'],
      thresholds: { statements: 85, lines: 85, functions: 85, branches: 80 },
    },
  },
});
