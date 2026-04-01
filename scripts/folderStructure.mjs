/**
 * Folder structure configuration for eslint-plugin-project-structure.
 *
 * Phase 2: warn mode — reports violations but does not block.
 * Phase 5: promote to error after file renames and restructuring.
 *
 * Rules:
 *   - components/**\/*.tsx  → PascalCase
 *   - lib/**\/*.ts          → kebab-case
 *   - utils/**\/*.ts        → kebab-case
 *   - hooks/**\/*.ts        → use{PascalCase}
 *   - emails/**\/*.tsx      → PascalCase
 *   - app/ is fully ignored (Next.js dictates file names)
 */
import { createFolderStructure } from 'eslint-plugin-project-structure';

export const folderStructureConfig = createFolderStructure({
  ignorePatterns: [
    // Next.js app router — naming dictated by framework
    'app/**',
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
  ],

  structure: [
    // Root-level files (middleware.ts, next.config.ts, etc.)
    { name: '*' },

    // ── components/ ──
    // .tsx component files must be PascalCase
    {
      name: 'components',
      children: [
        // Direct .tsx files: PascalCase
        { name: '{PascalCase}.tsx' },
        // Subfolders (ui/, booking/, pilgrim/, public/, etc.)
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

    // ── lib/ ──
    // .ts utility files must be kebab-case
    {
      name: 'lib',
      children: [
        { name: '{kebab-case}.ts' },
        // Subfolders (actions/, constants/)
        {
          name: '{kebab-case}',
          children: [
            { name: '{kebab-case}.ts' },
            // Nested subfolders (actions/organizer/)
            {
              name: '{kebab-case}',
              children: [{ name: '{kebab-case}.ts' }],
            },
          ],
        },
      ],
    },

    // ── utils/ ──
    // .ts utility files must be kebab-case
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

    // ── hooks/ ──
    // Hook files must follow use{PascalCase} pattern
    {
      name: 'hooks',
      children: [{ name: 'use{PascalCase}.ts' }],
    },

    // ── emails/ ──
    // Email templates are React components — PascalCase
    {
      name: 'emails',
      children: [{ name: '{PascalCase}.tsx' }, { name: '*.md' }],
    },
  ],
});
