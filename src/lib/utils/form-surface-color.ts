// Booking form inputs and the "Betaaloverzicht" box were painted with the
// organization's header colour. Headers are often dark (the default is black),
// which left dark text on a dark field at 390 px (card #397). A header colour
// only counts as a form surface when it is light enough to read dark text on.

const LIGHT_SURFACE_MIN_LUMINANCE = 0.6;
const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const HEX_RADIX = 16;
const SHORT_HEX_LENGTH = 3;
const CHANNEL_MAX = 255;
const LOW_CHANNEL_THRESHOLD = 0.03928;
const LOW_CHANNEL_DIVISOR = 12.92;
const GAMMA_OFFSET = 0.055;
const GAMMA_DIVISOR = 1.055;
const GAMMA_EXPONENT = 2.4;
const RED_WEIGHT = 0.2126;
const GREEN_WEIGHT = 0.7152;
const BLUE_WEIGHT = 0.0722;
const GREEN_START = 2;
const BLUE_START = 4;

function expandHex(hex: string): string {
  return hex.length === SHORT_HEX_LENGTH ? [...hex].map((digit) => digit + digit).join('') : hex;
}

function linearChannel(channel: number): number {
  const value = channel / CHANNEL_MAX;
  return value <= LOW_CHANNEL_THRESHOLD
    ? value / LOW_CHANNEL_DIVISOR
    : ((value + GAMMA_OFFSET) / GAMMA_DIVISOR) ** GAMMA_EXPONENT;
}

export function relativeLuminanceOfHex(color: string): number | null {
  const match = HEX_COLOR.exec(color.trim());
  if (!match) {
    return null;
  }
  const hex = expandHex(match[1]);
  const channel = (start: number) =>
    linearChannel(parseInt(hex.slice(start, start + 2), HEX_RADIX));
  return (
    RED_WEIGHT * channel(0) +
    GREEN_WEIGHT * channel(GREEN_START) +
    BLUE_WEIGHT * channel(BLUE_START)
  );
}

export function resolveFormSurfaceColor(
  headerBackgroundColor: string | null | undefined,
  fallback: string,
): string {
  const luminance = headerBackgroundColor ? relativeLuminanceOfHex(headerBackgroundColor) : null;
  return headerBackgroundColor && luminance !== null && luminance > LIGHT_SURFACE_MIN_LUMINANCE
    ? headerBackgroundColor
    : fallback;
}
