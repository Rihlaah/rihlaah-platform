import { type EmailLanguage, isRightToLeft } from './email-language';

import type { CSSProperties } from 'react';

// Card #703: e-mail styles are inline and written for left-to-right. For an
// Arabic e-mail the same objects are mirrored: left and right swap in padding,
// margin, border, radius, position, float and text-align. A left-to-right
// language gets the very same object back, so Dutch and English HTML stay as
// they were. Table cell order follows the `dir` attribute set by the layout.

type StyleMap = Record<string, CSSProperties>;

const SIDE_SWAP: Record<string, string> = { Left: 'Right', Right: 'Left' };
const PHYSICAL_SIDE_PROPERTY = /^(padding|margin|border|border(?:Top|Bottom)?|)(Left|Right)(.*)$/;
const BOX_SHORTHANDS = new Set(['padding', 'margin', 'borderWidth', 'borderColor', 'borderStyle']);
const CORNER_SHORTHANDS = new Set(['borderRadius']);
const MIRRORED_VALUES: Record<string, string> = { left: 'right', right: 'left' };
const EDGE_PROPERTIES = new Set(['left', 'right']);
const FOUR_VALUES = 4;
const TOP = 0;
const RIGHT = 1;
const BOTTOM = 2;
const LEFT = 3;

function mirrorPropertyName(name: string): string {
  if (EDGE_PROPERTIES.has(name)) {
    return name === 'left' ? 'right' : 'left';
  }
  const match = PHYSICAL_SIDE_PROPERTY.exec(name);
  if (!match || match[1] === undefined) {
    return name;
  }
  return `${match[1]}${SIDE_SWAP[match[2]]}${match[3]}`;
}

function swapTokens(value: string, first: number, second: number): string {
  const tokens = value.trim().split(/\s+(?![^(]*\))/);
  if (tokens.length !== FOUR_VALUES) {
    return value;
  }
  [tokens[first], tokens[second]] = [tokens[second], tokens[first]];
  return tokens.join(' ');
}

function mirrorValue(name: string, value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  if (name === 'textAlign' || name === 'float') {
    return MIRRORED_VALUES[value] ?? value;
  }
  if (BOX_SHORTHANDS.has(name)) {
    return swapTokens(value, RIGHT, LEFT);
  }
  if (CORNER_SHORTHANDS.has(name)) {
    return swapTokens(swapTokens(value, TOP, RIGHT), BOTTOM, LEFT);
  }
  return value;
}

/** One style object with every physical left/right swapped. */
export function mirrorStyle(style: CSSProperties): CSSProperties {
  return Object.fromEntries(
    Object.entries(style).map(([name, value]) => [
      mirrorPropertyName(name),
      mirrorValue(name, value),
    ]),
  ) as CSSProperties;
}

const mirroredCache = new WeakMap<StyleMap, StyleMap>();

function mirrorAll(styles: StyleMap): StyleMap {
  const cached = mirroredCache.get(styles);
  if (cached) {
    return cached;
  }
  const mirrored = Object.fromEntries(
    Object.entries(styles).map(([key, style]) => [key, mirrorStyle(style)]),
  );
  mirroredCache.set(styles, mirrored);
  return mirrored;
}

/** The styles of a template for the reading direction of `language`. */
export function directedStyles<Styles extends StyleMap>(
  styles: Styles,
  language: EmailLanguage,
): Styles {
  return isRightToLeft(language) ? (mirrorAll(styles) as Styles) : styles;
}
