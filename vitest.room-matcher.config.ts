import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/unit/room-assignment/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/services/room-assignment/room-matcher.ts'],
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './coverage-room-matcher',
      thresholds: {
        lines: 100,
        functions: 100,
        statements: 100,
        branches: 100,
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
});
