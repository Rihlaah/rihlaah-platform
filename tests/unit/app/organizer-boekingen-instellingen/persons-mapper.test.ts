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

const { normalizePersons, personsAreValid } =
  await import('@/app/dashboard/organisator/boekingen/instellingen/page');

// Card #240 slice P6: org-settings-page ("boekingen/instellingen") person-type mappers.

describe('normalizePersons', () => {
  it('fills price_rule/room_places defaults on a legacy item with no new fields', () => {
    const [normalized] = normalizePersons([{ name: 'Volwassenen', description: 'Vanaf 12 jaar' }]);

    expect(normalized.price_rule).toEqual({ kind: 'none' });
    expect(normalized.room_places).toBe(1);
    expect(normalized.active).toBe(true);
    expect(normalized.sortOrder).toBe(0);
    expect(normalized.id).toBeTruthy();
  });

  it('keeps an existing price_rule/room_places/label_singular untouched', () => {
    const [normalized] = normalizePersons([
      {
        id: 'p1',
        name: 'Baby',
        price_rule: { kind: 'discount', amount: 125 },
        room_places: 1,
        label_singular: 'Baby',
      },
    ]);

    expect(normalized).toMatchObject({
      id: 'p1',
      price_rule: { kind: 'discount', amount: 125 },
      room_places: 1,
      label_singular: 'Baby',
    });
  });
});

describe('personsAreValid', () => {
  it('is true once normalized', () => {
    expect(personsAreValid(normalizePersons([{ name: 'Volwassenen' }]))).toBe(true);
  });

  it('is false when a discount row has 0 room places', () => {
    expect(
      personsAreValid([
        { name: 'Kind', price_rule: { kind: 'discount', amount: 10 }, room_places: 0 },
      ]),
    ).toBe(false);
  });
});
