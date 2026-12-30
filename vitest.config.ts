import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'scripts/**/*.spec.ts'],
    environment: 'node',
    // Native Canvas review scripts are CPU-heavy; keep the documented worker limit by default.
    maxWorkers: 1,
  },
});
