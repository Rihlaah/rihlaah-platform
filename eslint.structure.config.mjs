import { projectStructureParser, projectStructurePlugin } from 'eslint-plugin-project-structure';

import { folderStructureConfig } from './folder-structure.mjs';

const structureConfig = [
  // Global ignores (standalone object = truly global in flat config)
  {
    ignores: [
      '**/*.webp',
      'node_modules/**',
      '.next/**',
      'coverage/**',
      'backups/**',
      '_DELETE_ME_apps/**',
      'config/**',
      'packages/**',
      'public/**',
      'scripts/**',
      'docs/**',
      'tests/**',
      '.claude/**',
      '.github/**',
      '.husky/**',
      '.lhci/**',
      '.zap/**',
      '.vscode/**',
      'supabase/**',
      '**/*.keep',
      '**/*.json',
      '**/*.yaml',
      '**/*.yml',
      '**/*.css',
      '**/*.png',
      '**/*.ico',
      '**/*.py',
      '**/*.toml',
      '**/*.properties',
      '**/*.txt',
      '**/*.snap',
      '**/*.xlsx',
      '**/*.md',
      '**/*.sql',
      '**/.env*',
      '**/.editorconfig',
      '**/.gitignore',
      '**/.prettierrc',
      '**/.prettierignore',
      '**/tsconfig.tsbuildinfo',
    ],
  },

  // Folder structure rules
  {
    files: ['**'],
    ignores: ['projectStructure.cache.json'],
    languageOptions: { parser: projectStructureParser },
    plugins: { 'project-structure': projectStructurePlugin },
    rules: {
      'project-structure/folder-structure': ['warn', folderStructureConfig],
    },
  },
];

export default structureConfig;
