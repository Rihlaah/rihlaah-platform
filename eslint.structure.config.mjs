import { projectStructureParser, projectStructurePlugin } from 'eslint-plugin-project-structure';

import { folderStructureConfig } from './scripts/folderStructure.mjs';

export default [
  {
    files: ['**'],
    ignores: ['projectStructure.cache.json', '**/*.md', '**/*.sql', 'node_modules/**', '.next/**'],
    languageOptions: { parser: projectStructureParser },
    plugins: { 'project-structure': projectStructurePlugin },
    rules: {
      'project-structure/folder-structure': ['warn', folderStructureConfig],
    },
  },
];
