/* eslint-disable no-magic-numbers -- WCAG contrast formula constants */
import type { CSSProperties } from 'react';

// The CSS variables every Hajj page component styles itself with, so the
// Celebrity Hajj skin and the generic organization skin share all components.
export interface HajjTheme {
  '--hajj-accent': string; // buttons, active step, links
  '--hajj-accent-dark': string; // accent text on light surfaces, hover
  '--hajj-accent-text': string; // text on an accent button
  '--hajj-ink': string; // headings, dark chips
  '--hajj-muted': string; // body copy
  '--hajj-page': string; // page background
  '--hajj-surface': string; // cards, tiles
  '--hajj-surface-deep': string; // callouts, badges
  '--hajj-line': string; // hairlines
  '--hajj-check-idle': string; // unchecked checkbox / radio square
}

const LIGHT_TEXT = '#ffffff';
const DARK_TEXT = '#111111';
const MIN_CONTRAST = 4.5;
const HEX_COLOR = /^#([0-9a-f]{6})$/i;
const CHANNEL_MAX = 255;
const LINEAR_THRESHOLD = 0.03928;
const LUMINANCE_WEIGHTS = [0.2126, 0.7152, 0.0722];

function channelLuminance(channel: number): number {
  const value = channel / CHANNEL_MAX;
  return value <= LINEAR_THRESHOLD ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminanceOf(hex: string): number | null {
  const match = HEX_COLOR.exec(hex);
  if (!match) {
    return null;
  }
  const channels = [0, 2, 4].map((offset) => parseInt(match[1].slice(offset, offset + 2), 16));
  return channels.reduce(
    (sum, channel, index) => sum + channelLuminance(channel) * LUMINANCE_WEIGHTS[index],
    0,
  );
}

/** WCAG contrast ratio of two #rrggbb colours; 1 when either is not a hex colour. */
export function contrastRatio(firstHex: string, secondHex: string): number {
  const first = luminanceOf(firstHex);
  const second = luminanceOf(secondHex);
  if (first === null || second === null) {
    return 1;
  }
  const [lighter, darker] = first >= second ? [first, second] : [second, first];
  return (lighter + 0.05) / (darker + 0.05);
}

/** White or near-black, whichever reads better on `accent` (>= 4.5:1 when possible). */
export function readableTextOn(accent: string): string {
  const whiteRatio = contrastRatio(accent, LIGHT_TEXT);
  if (whiteRatio >= MIN_CONTRAST) {
    return LIGHT_TEXT;
  }
  return contrastRatio(accent, DARK_TEXT) > whiteRatio ? DARK_TEXT : LIGHT_TEXT;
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
    '--hajj-accent-text': readableTextOn(accent),
    '--hajj-ink': ink,
    '--hajj-muted': '#4b5563',
    '--hajj-page': '#ffffff',
    '--hajj-surface': branding.backgroundColor ?? '#f3f4f6',
    '--hajj-surface-deep': branding.headerBackgroundColor ?? '#e5e7eb',
    '--hajj-line': 'rgba(0, 0, 0, 0.1)',
    '--hajj-check-idle': branding.headerBackgroundColor ?? '#e5e7eb',
  };
}

export function themeToStyle(theme: HajjTheme): CSSProperties {
  return theme as unknown as CSSProperties;
}
