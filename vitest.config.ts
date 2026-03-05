import path from 'path';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Phase 5 TODO: Change alias from '.' to './src' after src/ migration.

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['node_modules', '.next', 'e2e', 'perf'],
    coverage: {
      provider: 'v8',
      include: [
        'lib/**/*.ts',
        'components/**/*.{ts,tsx}',
        'utils/**/*.ts',
        'app/api/**/*.ts',
      ],
      exclude: [
        'lib/types.ts',
        'lib/database.ts', // God file — Phase 6 concern
        'lib/email.ts', // Requires live Resend client
        '**/*.d.ts',
        '**/node_modules/**',
      ],
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './coverage',
      // Phase 3: thresholds only warn via check-coverage.mjs — never fail here
      // Phase 4 TODO: Add thresholds block and remove continue-on-error from CI:
      // thresholds: { functions: 89, branches: 75, lines: 80, statements: 80 }
    },
  },
  resolve: {
    alias: {
      // Mirrors tsconfig.json "paths": { "@/*": ["./*"] }
      '@': path.resolve(__dirname, '.'),
    },
  },
});
