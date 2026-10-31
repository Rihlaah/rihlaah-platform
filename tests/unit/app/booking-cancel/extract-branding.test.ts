import { describe, expect, it, vi } from 'vitest';

// Importing the page module (even for a single named export) runs its
// top-level `Roboto({...})` call, which needs Next's font-loader bundler
// transform — not present when Vitest imports the file directly. The CH
// (celebrity-holidays-hadj) branch also pulls in MetropolisFont.tsx's `localFont({...})`
// (card #270), so both font loaders need mocking.
vi.mock('next/font/google', () => ({
  Roboto: () => ({ className: 'roboto-mock', variable: '--font-roboto' }),
}));
vi.mock('next/font/local', () => ({
  default: () => ({ className: 'metropolis-mock' }),
}));

// This test only exercises extractBranding, not template resolution. The real
// registry eagerly imports every custom template (including
// CelebrityHolidaysHadjBookingPage, which pulls in a browser Supabase client via its GA
// hook), so it's mocked out the same way template-registry.test.ts does.
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  resolveCustomCancelTemplate: () => null,
}));

const { extractBranding } = await import('@/app/(public)/booking/cancel/BookingCancelPage');

describe('TC-EDGE-08: BookingCancelPage fallback branding', () => {
  it('falls back to the default header color and no logo when org settings are null', () => {
    const branding = extractBranding(null);

    expect(branding.headerBackgroundColor).toBe('#F9F4E8');
    expect(branding.logoUrl).toBeNull();
    expect(branding.buttonColor).toBeNull();
  });

  it('uses the organization branding when settings are present', () => {
    const branding = extractBranding({
      branding_header_background_color: '#123456',
      branding_logo_url: 'https://cdn.test/logo.png',
      branding_secondary_color: '#abcdef',
      branding_background_color: '#000000',
      branding_button_color: '#ff0000',
    });

    expect(branding.headerBackgroundColor).toBe('#123456');
    expect(branding.logoUrl).toBe('https://cdn.test/logo.png');
  });

  it('falls back per-field when an org settings row exists but individual columns are null', () => {
    const branding = extractBranding({
      branding_header_background_color: null,
      branding_logo_url: null,
      branding_secondary_color: null,
      branding_background_color: null,
      branding_button_color: null,
    });

    expect(branding.headerBackgroundColor).toBe('#F9F4E8');
    expect(branding.logoUrl).toBeNull();
  });
});
