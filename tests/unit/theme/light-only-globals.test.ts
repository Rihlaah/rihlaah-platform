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

const DEMO_TRAVEL_CSS = readFileSync(
  join(process.cwd(), 'src/components/booking/templates-demo-travels/demo-travel-site.css'),
  'utf8',
);

describe('the Demo Travel dark theme', () => {
  // The page canvas shows on overscroll; it used to get its dark colour from globals.css.
  it('colours the page canvas behind its dark theme itself', () => {
    expect(DEMO_TRAVEL_CSS).toContain("body:has(.dts-root[data-theme='dark'])");
    expect(DEMO_TRAVEL_CSS).toContain('body:has(.dts-root:not([data-theme]))');
  });
});
