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

/**
 * Converts modern CSS color formats (lab, oklab, etc.) to hex
 * Falls back to the provided default if conversion fails
 */
export function normalizeColor(color: string | null, fallback: string): string {
  if (!color || color.trim() === '') {
    return fallback;
  }

  // If already hex, return as-is
  if (color.startsWith('#')) {
    return color;
  }

  // If it's rgb/rgba, convert to hex
  const HEX_RADIX = 16;
  const rgbMatch = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgbMatch) {
    const red = parseInt(rgbMatch[1]).toString(HEX_RADIX).padStart(2, '0');
    const green = parseInt(rgbMatch[2]).toString(HEX_RADIX).padStart(2, '0');
    const blue = parseInt(rgbMatch[3]).toString(HEX_RADIX).padStart(2, '0');
    return `#${red}${green}${blue}`;
  }

  // For modern color functions (lab, oklab, etc.), return fallback
  // These cannot be reliably converted server-side
  if (
    color.includes('(') &&
    (color.startsWith('lab') ||
      color.startsWith('oklab') ||
      color.startsWith('oklch') ||
      color.startsWith('lch') ||
      color.startsWith('color'))
  ) {
    console.warn(`[branding] Modern color format detected, using fallback: ${color}`);
    return fallback;
  }

  // Return as-is for named colors or other formats
  return color;
}
