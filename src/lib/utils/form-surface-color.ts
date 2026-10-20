// Booking form inputs and the "Betaaloverzicht" box were painted with the
// organization's header colour. Headers are often dark (the default is black),
// which left dark text on a dark field at 390 px (card #397). A header colour
// only counts as a form surface when it is light enough to read dark text on.

const LIGHT_SURFACE_MIN_LUMINANCE = 0.6;
const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const HEX_RADIX = 16;
const SRGB_LINEAR_THRESHOLD = 0.03928;

function expandHex(hex: string): string {
  return hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
}

function linearChannel(channel: number): number {
  const value = channel / 255;
  return value <= SRGB_LINEAR_THRESHOLD ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminanceOfHex(color: string): number | null {
  const match = HEX_COLOR.exec(color.trim());
  if (!match) {
    return null;
  }
  const hex = expandHex(match[1]);
  const [red, green, blue] = [0, 2, 4].map((start) =>
    linearChannel(parseInt(hex.slice(start, start + 2), HEX_RADIX)),
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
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
