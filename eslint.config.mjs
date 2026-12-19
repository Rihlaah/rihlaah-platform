import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import nextConfig from 'eslint-config-next';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import importX from 'eslint-plugin-import-x';
import { projectStructureParser, projectStructurePlugin } from 'eslint-plugin-project-structure';
import { folderStructureConfig } from './folder-structure.mjs';

export default tseslint.config(
  // Folder structure & naming conventions (uses its own parser)
  {
    files: ['**'],
    ignores: ['projectStructure.cache.json', '**/*.md', '**/*.sql'],
    languageOptions: { parser: projectStructureParser },
    plugins: { 'project-structure': projectStructurePlugin },
    rules: {
      'project-structure/folder-structure': ['error', folderStructureConfig],
    },
  },

  // Base configs
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...nextConfig,

  // Global ignores
  {
    ignores: [
      '**/*.webp',
      // In a git worktree `.git` is a one-line pointer file; never lint it.
      '.git',
      '.next/',
      '.nvmrc',
      '.pnpmfile.cjs',
      'node_modules/',
      'coverage/',
      'coverage-room-matcher/',
      'backups/',
      '_DELETE_ME_apps/',
      'supabase/.temp/',
      'packages/',
      'config/',
      'scripts/',
      'docs/',
      '.husky/',
      '.opencode/',
      '.lhci/',
      '.github/',
      'public/',
      '**/*.generated.*',
      '**/*.md',
      '**/*.sql',
      '**/*.css',
      '**/*.json',
      '**/*.yaml',
      '**/*.yml',
      '**/*.png',
      '**/*.woff2',
      '**/*.ico',
      '**/*.snap',
      '**/*.properties',
      '**/*.toml',
      '**/*.txt',
      '**/*.tsv',
      '**/*.py',
      '**/*.keep',
      '**/*.xlsx',
      '**/.env*',
      '**/.editorconfig',
      '**/.gitignore',
      '**/.prettierrc',
      '**/.prettierignore',
      '**/.semgrepignore',
      '**/tsconfig.tsbuildinfo',
    ],
  },

  // Main rules for all TS/TSX files
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      'simple-import-sort': simpleImportSort,
      'import-x': importX,
    },
    rules: {
      // === Import organization ===
      'simple-import-sort/imports': [
        'error',
        {
          groups: [
            ['^\\u0000'], // Side effects ('use server', CSS)
            ['^node:'], // Node built-ins
            ['^react', '^next'], // React / Next.js
            ['^@supabase', '^@tiptap', '^@?\\w'], // Third-party packages
            ['^@/lib', '^@/components', '^@/utils', '^@/emails', '^@/hooks'], // Internal
            ['^\\.'], // Relative imports
            ['^.*\\u0000$'], // Type imports (last)
          ],
        },
      ],
      'simple-import-sort/exports': 'error',
      'import-x/no-duplicates': 'error',
      'import-x/first': 'error',
      'import-x/newline-after-import': 'error',
      'import-x/no-self-import': 'error',

      // === TypeScript ===
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          fixStyle: 'separate-type-imports',
        },
      ],

      // === Clean code (from .claude/rules/clean-code.md) ===
      'max-lines-per-function': ['warn', { max: 50, skipBlankLines: true, skipComments: true }],
      'max-params': ['warn', { max: 3 }],
      complexity: ['warn', 10],
      'max-depth': ['warn', 4],
      'no-nested-ternary': 'warn',
      curly: ['error', 'all'],
      'id-length': ['warn', { min: 2, exceptions: ['i', 'j', 'x', 'y', 'e', '_'] }],

      // === Code quality ===
      'no-console': ['warn', { allow: ['error', 'warn'] }],
      'no-restricted-imports': [
        'warn',
        {
          paths: [
            {
              name: '@supabase/supabase-js',
              importNames: ['createClient'],
              message: 'Use @/lib/supabaseAdminClient or @/lib/supabaseClient instead.',
            },
          ],
        },
      ],

      // === React ===
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',

      // React Compiler diagnostics. These were turned on as errors when
      // eslint-plugin-react-hooks was bumped to v7 (via eslint-config-next).
      // The codebase predates the React Compiler and has pre-existing
      // violations (set-state-in-effect data-fetching, manual memoization,
      // purity) across the dashboard, so enabling them broke CI on every
      // human-authored PR. Scoped to 'off' until a dedicated React Compiler
      // migration cleans them up — do NOT re-enable without doing that work.
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/immutability': 'off',
    },
  },

  // Stricter rules for business logic (lib/ and utils/)
  {
    files: ['**/lib/**/*.ts', '**/utils/**/*.ts'],
    rules: {
      'no-magic-numbers': [
        'warn',
        {
          ignore: [0, 1, -1, 2, 100, 1000],
          ignoreArrayIndexes: true,
          ignoreDefaultValues: true,
        },
      ],
    },
  },

  // Relaxed rules for page components (inherently large during Phase 2)
  {
    files: ['**/app/**/page.tsx'],
    rules: {
      'max-lines-per-function': 'off',
    },
  },

  // Test files: vitest describe blocks are inherently large; arrow-callback
  // single-char params are idiomatic in tests.
  {
    files: ['tests/**/*.{ts,tsx}', '**/*.test.{ts,tsx}', '**/*.spec.{ts,tsx}'],
    rules: {
      'max-lines-per-function': 'off',
      'id-length': 'off',
      'max-params': 'off',
    },
  },
);
