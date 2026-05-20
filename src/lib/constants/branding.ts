import type { EmailBranding } from '@/emails/EmailLayout';

// ============================================
// Default Branding Values
// ============================================

export const DEFAULT_BRANDING: EmailBranding = {
  logoUrl: '',
  headerBackgroundColor: '#D4A574', // Warm beige/gold
  buttonColor: '#2563EB', // Blue
  companyName: 'Rihlaah',
  companyEmail: 'info@rihlaah.com',
  companyPhone: '',
};

// ============================================
// Helper Function: Convert Color to Hex
// ============================================

const HEX_RADIX = 16;
const MODERN_COLOR_PREFIXES = ['lab', 'oklab', 'oklch', 'lch', 'color'];

function isModernColorFormat(color: string): boolean {
  return color.includes('(') && MODERN_COLOR_PREFIXES.some((prefix) => color.startsWith(prefix));
}

function rgbToHex(rgbMatch: RegExpMatchArray): string {
  const red = parseInt(rgbMatch[1]).toString(HEX_RADIX).padStart(2, '0');
  const green = parseInt(rgbMatch[2]).toString(HEX_RADIX).padStart(2, '0');
  const blue = parseInt(rgbMatch[3]).toString(HEX_RADIX).padStart(2, '0');
  return `#${red}${green}${blue}`;
}

export function normalizeColor(color: string | null, fallback: string): string {
  if (!color || color.trim() === '') {
    return fallback;
  }

  if (color.startsWith('#')) {
    return color;
  }

  const rgbMatch = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgbMatch) {
    return rgbToHex(rgbMatch);
  }

  if (isModernColorFormat(color)) {
    console.warn(`[branding] Modern color format detected, using fallback: ${color}`);
    return fallback;
  }

  return color;
}
