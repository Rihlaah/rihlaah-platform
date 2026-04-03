import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['node_modules', '.next', 'tests/e2e', 'tests/perf'],
    coverage: {
      provider: 'v8',
      include: [
        'src/lib/**/*.ts',
        'src/components/**/*.{ts,tsx}',
        'src/hooks/**/*.ts',
        'src/emails/**/*.tsx',
        // Legacy root paths — remove after 5E migration completes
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
      // Points to root during 5A-5E — shims at lib/, utils/, hooks/ forward to src/
      // Flip to path.resolve(__dirname, 'src') when all files are migrated (post-5E)
      '@': path.resolve(__dirname, '.'),
    },
  },
});
