import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const GLOBALS_CSS = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');

describe('the platform has no dark theme', () => {
  // A dark override turned inherited text light grey inside white forms.
  it('keeps globals.css free of a prefers-color-scheme dark override', () => {
    expect(GLOBALS_CSS).not.toMatch(/prefers-color-scheme\s*:\s*dark/);
  });
});
