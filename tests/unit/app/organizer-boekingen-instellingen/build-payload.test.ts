import { describe, expect, it, vi } from 'vitest';

// Importing the page module (even for a handful of named exports) runs its
// top-level `import { supabase } from '@/lib/supabase/client'` (directly,
// and transitively via useSettings.ts), which otherwise creates a real
// Supabase browser client and throws without NEXT_PUBLIC_SUPABASE_URL —
// mirrors tests/ui/InvoicePage.test.tsx.
vi.mock('@/lib/supabase/client', () => ({
  supabase: { auth: { getSession: vi.fn() } },
}));

// The page pulls in OrganizerHeader -> Logo, which calls next/font/google's
// Lexend_Deca() at module scope — Next's font-loader bundler transform
// isn't present when Vitest imports the file directly (see
// tests/unit/app/booking-cancel/extract-branding.test.ts).
vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-mock', variable: '--font-lexend' }),
}));

const { buildPayload } = await import('@/app/dashboard/organisator/boekingen/instellingen/page');

// Card #576: the checkout template and favicon are admin-only (admin portal).
describe('buildPayload', () => {
  it('never sends the admin-only checkout template or favicon', () => {
    const settingsRow = {
      welcome_text: 'Welkom',
      checkout_template: 'demo-travels',
      favicon_url: '/favicons/demo-travels.svg',
    };

    const payload = buildPayload(settingsRow);

    expect(payload).toEqual({ welcome_text: 'Welkom' });
  });
});
