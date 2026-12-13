/**
 * Folder structure configuration for eslint-plugin-project-structure.
 *
 * Rules (all paths are relative to src/):
 *   - src/components/**\/*.tsx  → PascalCase
 *   - src/lib/**\/*.ts          → kebab-case
 *   - src/hooks/**\/*.ts        → use{PascalCase}
 *   - src/emails/**\/*.tsx      → PascalCase
 *   - src/app/ is fully ignored (Next.js dictates file names)
 */
import { createFolderStructure } from 'eslint-plugin-project-structure';

export const folderStructureConfig = createFolderStructure({
  ignorePatterns: [
    // Next.js app router — naming dictated by framework
    'src/app/**',
    // The glob above skips dot-folders; /.well-known is a Next.js route too (card #618)
    'src/app/.well-known/**',
    // Build artifacts & dependencies
    '.next/**',
    'node_modules/**',
    'public/**',
    'supabase/**',
    // Config files at root
    '*.config.*',
    '*.mjs',
    '*.json',
    '*.md',
    '*.yaml',
    '*.yml',
    // Non-source files
    '**/*.md',
    '**/*.css',
    '**/*.sql',
    '**/*.sh',
    '**/*.js',
    // Scripts folder (Python, not subject to TS naming rules)
    'scripts/**',
    // Docs
    'docs/**',
    // Non-source directories
    'coverage/**',
    'tests/**',
    '.claude/**',
    '.github/**',
    '.husky/**',
    '.lhci/**',
    '.vscode/**',
    // Placeholder files
    '**/*.keep',
  ],

  structure: [
    // Root-level files (proxy.ts, next.config.ts, etc.)
    { name: '*' },

    // ── src/ ──
    {
      name: 'src',
      children: [
        // Next.js requires proxy.ts inside src/ when app/ lives in src/app/
        { name: 'proxy.ts' },

        // ── src/components/ ──
        // .tsx component files must be PascalCase
        {
          name: 'components',
          children: [
            { name: '{PascalCase}.tsx' },
            {
              name: '{camelCase}',
              children: [
                { name: '{PascalCase}.tsx' },
                { name: '*.md' },
                {
                  name: '{kebab-case}',
                  children: [{ name: '{PascalCase}.tsx' }, { name: '*.md' }],
                },
              ],
            },
            {
              name: '{kebab-case}',
              children: [
                { name: '{PascalCase}.tsx' },
                { name: '*.md' },
                {
                  name: '{kebab-case}',
                  children: [{ name: '{PascalCase}.tsx' }, { name: '*.md' }],
                },
              ],
            },
          ],
        },

        // ── src/lib/ ──
        // .ts utility files must be kebab-case
        {
          name: 'lib',
          children: [
            { name: '{kebab-case}.ts' },
            {
              name: '{kebab-case}',
              children: [
                { name: '{kebab-case}.ts' },
                { name: '{kebab-case}.schema.ts' },
                {
                  name: '{kebab-case}',
                  children: [
                    { name: '{kebab-case}.ts' },
                    { name: '{kebab-case}.schema.ts' },
                    // Nested subdirectories (e.g. services/discount/discount-validators/)
                    {
                      name: '{kebab-case}',
                      children: [{ name: '{kebab-case}.ts' }, { name: '{kebab-case}.schema.ts' }],
                    },
                  ],
                },
              ],
            },
          ],
        },

        // ── src/hooks/ ──
        // Hook files must follow use{PascalCase} pattern
        {
          name: 'hooks',
          children: [
            { name: 'use{PascalCase}.ts' },
            // React Query hooks: one file per entity (queries + mutations)
            { name: 'queries', children: [{ name: 'use{PascalCase}.ts' }] },
            // Hajj photo tool hooks (card #683)
            { name: 'hajj-photo', children: [{ name: 'use{PascalCase}.ts' }] },
          ],
        },

        // ── src/emails/ ──
        // Email templates are React components — PascalCase
        {
          name: 'emails',
          children: [{ name: '{PascalCase}.tsx' }, { name: '*.md' }],
        },
      ],
    },
  ],
});
