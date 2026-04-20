/**
 * Folder structure configuration for eslint-plugin-project-structure.
 *
 * Phase 2: warn mode — reports violations but does not block.
 * Phase 5: promote to error after file renames and restructuring.
 *
 * Rules (all paths are relative to src/):
 *   - src/components/**\/*.tsx  → PascalCase
 *   - src/lib/**\/*.ts          → kebab-case
 *   - src/hooks/**\/*.ts        → use{PascalCase}
 *   - src/emails/**\/*.tsx      → PascalCase
 *   - src/app/ is fully ignored (Next.js dictates file names)
 *   - app/ (root) is also ignored until migrated in 5E
 */
import { createFolderStructure } from 'eslint-plugin-project-structure';

export const folderStructureConfig = createFolderStructure({
  ignorePatterns: [
    // Next.js app router — naming dictated by framework (both locations during migration)
    'app/**',
    'src/app/**',
    // Build artifacts & dependencies
    '.next/**',
    'node_modules/**',
    'public/**',
    'supabase/**',
    'packages/**',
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
    // Analysis files at root
    'analysis/**',
    'migrations/**',
    'backups/**',
    // Non-source directories
    'coverage/**',
    '_DELETE_ME_apps/**',
    'config/**',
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
    // Root-level files (middleware.ts, next.config.ts, etc.)
    { name: '*' },

    // ── src/ ──
    {
      name: 'src',
      children: [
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
          children: [{ name: 'use{PascalCase}.ts' }],
        },

        // ── src/emails/ ──
        // Email templates are React components — PascalCase
        {
          name: 'emails',
          children: [{ name: '{PascalCase}.tsx' }, { name: '*.md' }],
        },
      ],
    },

    // ── Legacy root paths (shims only — remove in 5E when alias is flipped) ──
    {
      name: 'components',
      children: [
        { name: '{PascalCase}.tsx' },
        {
          name: '{camelCase}',
          children: [{ name: '{PascalCase}.tsx' }, { name: '*.md' }],
        },
        {
          name: '{kebab-case}',
          children: [{ name: '{PascalCase}.tsx' }, { name: '*.md' }],
        },
      ],
    },
    {
      name: 'lib',
      children: [
        { name: '{kebab-case}.ts' },
        {
          name: '{kebab-case}',
          children: [
            { name: '{kebab-case}.ts' },
            {
              name: '{kebab-case}',
              children: [{ name: '{kebab-case}.ts' }],
            },
          ],
        },
      ],
    },
    {
      name: 'utils',
      children: [
        { name: '{kebab-case}.ts' },
        {
          name: '{kebab-case}',
          children: [{ name: '{kebab-case}.ts' }],
        },
      ],
    },
    {
      name: 'hooks',
      children: [{ name: 'use{PascalCase}.ts' }],
    },
    {
      name: 'emails',
      children: [{ name: '{PascalCase}.tsx' }, { name: '*.md' }],
    },
  ],
});
