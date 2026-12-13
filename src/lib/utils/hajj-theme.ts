/* eslint-disable no-magic-numbers -- WCAG contrast formula constants */
import { resolveFormSurfaceColor } from '@/lib/utils/form-surface-color';

import type { CSSProperties } from 'react';

// The CSS variables every Hajj page component styles itself with, so the
// Celebrity Hajj skin and the generic organization skin share all components.
export interface HajjTheme {
  '--hajj-accent': string; // buttons, active step, links
  '--hajj-accent-dark': string; // accent text on light surfaces, hover
  '--hajj-accent-text': string; // text on an accent button
  '--hajj-ink': string; // headings, dark chips
  '--hajj-ink-page': string; // titles that sit straight on the page background
  '--hajj-band': string; // header and footer band
  '--hajj-band-text': string; // text on the header and footer band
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
const SHORT_HEX_COLOR = /^#([0-9a-f]{3})$/i;
const CHANNEL_MAX = 255;
const LINEAR_THRESHOLD = 0.03928;
const LUMINANCE_WEIGHTS = [0.2126, 0.7152, 0.0722];

function channelLuminance(channel: number): number {
  const value = channel / CHANNEL_MAX;
  return value <= LINEAR_THRESHOLD ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function sixDigitHex(hex: string): string | null {
  const trimmed = hex.trim();
  const short = SHORT_HEX_COLOR.exec(trimmed);
  if (short) {
    return `#${[...short[1]].map((digit) => digit + digit).join('')}`;
  }
  return HEX_COLOR.test(trimmed) ? trimmed : null;
}

function luminanceOf(hex: string): number | null {
  const full = sixDigitHex(hex);
  const match = full ? HEX_COLOR.exec(full) : null;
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

// The fallbacks of the default booking page (resolveBrandingValues in PublicBookingPage.tsx and the
// "|| '#000'" of its buttons and text), so the Hajj page of an organization without a custom
// template looks like its booking page.
const BOOKING_PAGE_BACKGROUND = '#f3f4f6';
const BOOKING_HEADER_BACKGROUND = '#000000';
const BOOKING_BUTTON_COLOR = '#000000';
const BOOKING_TEXT_COLOR = '#000000';
const BOOKING_FORM_SURFACE_FALLBACK = '#F3F1EC';
const BOOKING_LABEL_GRAY = '#4b5563';
const CARD_SURFACE = '#ffffff';
const CHECK_IDLE = '#e5e7eb';

export interface GenericBranding {
  buttonColor: string | null;
  textColor: string | null;
  backgroundColor: string | null;
  headerBackgroundColor: string | null;
}

function isReadableOnAll(color: string, backgrounds: string[]): boolean {
  return backgrounds.every((background) => contrastRatio(color, background) >= MIN_CONTRAST);
}

/** The first candidate that reads on every background; `fallback` when none does. */
function firstReadable(candidates: string[], backgrounds: string[], fallback: string): string {
  return candidates.find((color) => isReadableOnAll(color, backgrounds)) ?? fallback;
}

/**
 * Theme of an organization without a custom Hajj template: the look of its default booking page.
 * The cards are white, so every text colour is checked against white and against the page.
 */
export function genericHajjTheme(branding: GenericBranding): HajjTheme {
  const page = branding.backgroundColor ?? BOOKING_PAGE_BACKGROUND;
  const band = branding.headerBackgroundColor ?? BOOKING_HEADER_BACKGROUND;
  const accent = branding.buttonColor ?? BOOKING_BUTTON_COLOR;
  const ownInk = branding.textColor ?? BOOKING_TEXT_COLOR;
  const ink = isReadableOnAll(ownInk, [CARD_SURFACE]) ? ownInk : DARK_TEXT;
  const inkPage = firstReadable([ink], [page], readableTextOn(page));
  return {
    '--hajj-accent': accent,
    '--hajj-accent-dark': firstReadable([accent], [CARD_SURFACE], ink),
    '--hajj-accent-text': readableTextOn(accent),
    '--hajj-ink': ink,
    '--hajj-ink-page': inkPage,
    '--hajj-band': band,
    '--hajj-band-text': readableTextOn(band),
    '--hajj-muted': firstReadable([BOOKING_LABEL_GRAY, ink], [CARD_SURFACE, page], inkPage),
    '--hajj-page': page,
    '--hajj-surface': page,
    '--hajj-surface-deep': resolveFormSurfaceColor(band, BOOKING_FORM_SURFACE_FALLBACK),
    '--hajj-line': 'rgba(0, 0, 0, 0.1)',
    '--hajj-check-idle': CHECK_IDLE,
  };
}

export function themeToStyle(theme: HajjTheme): CSSProperties {
  return theme as unknown as CSSProperties;
}
