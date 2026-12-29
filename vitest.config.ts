import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vitest/config';

const DOM_TESTS = 'tests/**/*.{test,spec}.tsx';
const EXCLUDED_TESTS = ['node_modules', '.next', 'tests/e2e', 'tests/perf'];
// The CI host runs several jobs at once, so a correct but heavy test can take longer than Vitest's 5s.
const TEST_TIMEOUT_MS = 30_000;

export default defineConfig({
  plugins: [react()],
  // Stylesheets imported by components (the Demo Travel template) are not needed to assert behaviour:
  // an empty inline PostCSS config keeps Vite from loading postcss.config.mjs (Tailwind) in tests.
  css: { postcss: { plugins: [] } },
  test: {
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    testTimeout: TEST_TIMEOUT_MS,
    hookTimeout: TEST_TIMEOUT_MS,
    // Booting jsdom costs ~1s per test file and used to dominate the suite
    // (environment time was ~4x the actual test time). Only component tests
    // need a DOM, so they get their own jsdom project; everything else runs
    // in plain node. A .ts test that renders hooks or touches window/document
    // opts in with a `// @vitest-environment jsdom` docblock on line 1.
    projects: [
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          setupFiles: ['./tests/setup-dom.ts'],
          include: [DOM_TESTS, 'tests/ui/**/*.{test,spec}.{ts,tsx}'],
          exclude: EXCLUDED_TESTS,
        },
      },
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['tests/**/*.{test,spec}.ts'],
          exclude: [...EXCLUDED_TESTS, 'tests/ui/**'],
        },
      },
    ],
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
      // Aligned with tsconfig: @/* resolves to ./src/* only (post-5E restriction)
      '@': path.resolve(__dirname, 'src'),
      'server-only': path.resolve(__dirname, 'tests/stubs/server-only.ts'),
    },
  },
});
