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
    const persons = normalizePersons([{ name: 'Volwassenen', category: 'adult', min_age: 12 }]);
    expect(personsAreValid(persons)).toBe(true);
  });

  it('is false when a discount row has 0 room places', () => {
    expect(
      personsAreValid([
        { name: 'Kind', price_rule: { kind: 'discount', amount: 10 }, room_places: 0 },
      ]),
    ).toBe(false);
  });
});

// Card #622: category + age bounds survive the org page's normalizers and save payload.
describe('category and age bounds (Card #622)', () => {
  it('normalizePersons keeps category, min_age and max_age', async () => {
    const { normalizePersons } =
      await import('@/app/dashboard/organisator/boekingen/instellingen/page');
    const [normalized] = normalizePersons([
      { id: 'p1', name: 'Kinderen', category: 'child', min_age: 2, max_age: 17 },
    ]);

    expect(normalized).toMatchObject({ category: 'child', min_age: 2, max_age: 17 });
  });

  it('normalizeExtras keeps category and code, and leaves a legacy extra without category', async () => {
    const { normalizeExtras, extrasAreValid } =
      await import('@/app/dashboard/organisator/boekingen/instellingen/page');
    const [withCategory, legacy] = normalizeExtras([
      { id: 'e1', code: 'diner', name: 'Diner', category: 'dinner' },
      { id: 'e2', name: 'Oud' },
    ]);

    expect(withCategory).toMatchObject({ code: 'diner', category: 'dinner' });
    expect(legacy.category).toBeNull();
    expect(extrasAreValid([withCategory, legacy])).toBe(false);
  });

  it('personsAreValid blocks a person type without category', async () => {
    const { personsAreValid } =
      await import('@/app/dashboard/organisator/boekingen/instellingen/page');

    expect(personsAreValid([{ name: 'Kind', min_age: 2, max_age: 11 }])).toBe(false);
    expect(personsAreValid([{ name: 'Kind', category: 'child', min_age: 2, max_age: 11 }])).toBe(
      true,
    );
  });

  it('buildPayload always sends category, min_age and max_age (null = no maximum)', async () => {
    const { buildPayload } =
      await import('@/app/dashboard/organisator/boekingen/instellingen/page');
    const payload = buildPayload({
      persons_config: [{ id: 'p1', name: 'Volwassenen', category: 'adult', min_age: 12 }],
      extras_config: [{ id: 'e1', name: 'Diner', category: 'dinner' }],
    });

    expect(payload.persons_config).toEqual([
      { name: 'Volwassenen', category: 'adult', min_age: 12, max_age: null },
    ]);
    expect(payload.extras_config).toEqual([
      { name: 'Diner', category: 'dinner', max_per_person: 1 },
    ]);
  });
});
