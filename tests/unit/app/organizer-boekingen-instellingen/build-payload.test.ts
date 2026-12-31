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

const { buildPayload, normalizeFaqs } =
  await import('@/app/dashboard/organisator/boekingen/instellingen/page');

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

  // Card #757: the organisation's labelled texts are saved with the legacy fields derived from them.
  it('derives the legacy text fields from the labelled texts of the modal config', () => {
    const payload = buildPayload({
      modal_config: {
        promotion_label: 'Deal',
        text_items: [
          { label: ' Periode ', value: 'December' },
          { label: 'Beoordeling', value: '700+' },
        ],
      },
    });

    expect(payload.modal_config).toMatchObject({
      promotion_label: 'Deal',
      text_items: [
        { label: 'Periode', value: 'December' },
        { label: 'Beoordeling', value: '700+' },
      ],
      text_field_1: 'December',
      text_field_2: '700+',
      text_field_3: '',
    });
  });

  it('keeps the group of a FAQ question, and drops an empty one', () => {
    const rows = normalizeFaqs([
      { question: 'Q1', answer: 'A1', category: ' Betalen ' },
      { question: 'Q2', answer: 'A2' },
    ]);

    expect(buildPayload({ faq_default: rows }).faq_default).toEqual([
      { order: 1, question: 'Q1', answer: 'A1', category: 'Betalen' },
      { order: 2, question: 'Q2', answer: 'A2' },
    ]);
  });

  it('sends no modal config when there is none', () => {
    expect(buildPayload({ welcome_text: 'Welkom' })).toEqual({ welcome_text: 'Welkom' });
  });
});

// Card #795: the maximum per person is always saved explicitly.
describe('buildPayload extras', () => {
  it('writes max_per_person as 1 or null on every extra', () => {
    const payload = buildPayload({
      extras_config: [
        { name: 'Diner', category: 'dinner' },
        { name: 'Koffer', category: 'baggage' },
        { name: 'Visum', category: 'visa', max_per_person: null },
      ],
    });

    expect(payload.extras_config?.map((extra) => extra.max_per_person)).toEqual([1, null, null]);
  });
});
