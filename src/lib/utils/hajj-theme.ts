import type { CSSProperties } from 'react';

// The CSS variables every Hajj page component styles itself with, so the
// Celebrity Hajj skin and the generic organization skin share all components.
export interface HajjTheme {
  '--hajj-accent': string; // buttons, active step, links
  '--hajj-accent-dark': string; // accent text on light surfaces, hover
  '--hajj-on-accent': string; // text on an accent button
  '--hajj-ink': string; // headings, dark chips
  '--hajj-muted': string; // body copy
  '--hajj-page': string; // page background
  '--hajj-surface': string; // cards, tiles
  '--hajj-surface-deep': string; // callouts, badges
  '--hajj-line': string; // hairlines
}

const DEFAULT_ACCENT = '#b38944';
const DEFAULT_INK = '#1f2937';

export interface GenericBranding {
  buttonColor: string | null;
  textColor: string | null;
  backgroundColor: string | null;
  headerBackgroundColor: string | null;
}

/** Theme of an organization without a custom Hajj template: its branding_* values. */
export function genericHajjTheme(branding: GenericBranding): HajjTheme {
  const accent = branding.buttonColor ?? DEFAULT_ACCENT;
  const ink = branding.textColor ?? DEFAULT_INK;
  return {
    '--hajj-accent': accent,
    '--hajj-accent-dark': accent,
    '--hajj-on-accent': '#ffffff',
    '--hajj-ink': ink,
    '--hajj-muted': '#4b5563',
    '--hajj-page': '#ffffff',
    '--hajj-surface': branding.backgroundColor ?? '#f3f4f6',
    '--hajj-surface-deep': branding.headerBackgroundColor ?? '#e5e7eb',
    '--hajj-line': 'rgba(0, 0, 0, 0.1)',
  };
}

export function themeToStyle(theme: HajjTheme): CSSProperties {
  return theme as unknown as CSSProperties;
}
