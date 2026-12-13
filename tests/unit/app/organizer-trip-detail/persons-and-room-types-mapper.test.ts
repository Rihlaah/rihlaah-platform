import { describe, expect, it, vi } from 'vitest';

// Importing the page module (even for a handful of named exports) runs its
// top-level `import { supabase } from '@/lib/supabase/client'`, which
// otherwise creates a real Supabase browser client and throws without
// NEXT_PUBLIC_SUPABASE_URL — mirrors tests/ui/InvoicePage.test.tsx.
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

const { normalizeTripPersonsConfig, tripPersonsAreValid, expandRoomTypesForSave } =
  await import('@/app/dashboard/organisator/reizen/[id]/page');

// Card #240 slice P6: trip-page ("reizen/[id]") person-type mappers used by
// the Personen editor, plus the Kamertypes save expansion (which must leave
// room capacity to the kamerindeling page).

describe('normalizeTripPersonsConfig', () => {
  it('fills price_rule/room_places defaults on a legacy item with no new fields', () => {
    const [normalized] = normalizeTripPersonsConfig([
      { name: 'Volwassenen', description: 'Vanaf 12 jaar' },
    ]);

    expect(normalized.name).toBe('Volwassenen');
    expect(normalized.price_rule).toEqual({ kind: 'none' });
    expect(normalized.room_places).toBe(1);
    expect(normalized.active).toBe(true);
    expect(normalized.id).toBeTruthy();
  });

  it('keeps an existing price_rule/room_places/label_singular untouched', () => {
    const [normalized] = normalizeTripPersonsConfig([
      {
        id: 'p1',
        name: 'Kinderen zonder bed',
        price_rule: { kind: 'fixed', amount: 1375 },
        room_places: 0,
        label_singular: 'Kind zonder bed',
      },
    ]);

    expect(normalized).toMatchObject({
      id: 'p1',
      price_rule: { kind: 'fixed', amount: 1375 },
      room_places: 0,
      label_singular: 'Kind zonder bed',
    });
  });

  it('resolves sortOrder by array index when absent', () => {
    const normalized = normalizeTripPersonsConfig([{ name: 'A' }, { name: 'B' }]);
    expect(normalized[0].sortOrder).toBe(0);
    expect(normalized[1].sortOrder).toBe(1);
  });

  it('returns an empty array for a non-array input', () => {
    expect(normalizeTripPersonsConfig(null)).toEqual([]);
    expect(normalizeTripPersonsConfig(undefined)).toEqual([]);
  });
});

describe('tripPersonsAreValid', () => {
  it('is true for a valid, normalized list', () => {
    const persons = normalizeTripPersonsConfig([
      { name: 'Volwassenen', category: 'adult', min_age: 12 },
    ]);
    expect(tripPersonsAreValid(persons)).toBe(true);
  });

  it('is false when a fixed-price row still has room places', () => {
    expect(
      tripPersonsAreValid([
        { name: 'Kinderen', price_rule: { kind: 'fixed', amount: 100 }, room_places: 1 },
      ]),
    ).toBe(false);
  });

  it('is false when a row has no name', () => {
    expect(tripPersonsAreValid([{ name: '' }])).toBe(false);
  });
});

describe('expandRoomTypesForSave', () => {
  it('expands one entry per underlying room_type_counts id', () => {
    const expanded = expandRoomTypesForSave([
      { id: 'rt-1', all_ids: ['rt-1', 'rt-2'], price_per_person: 100 },
    ]);

    expect(expanded.map((entry) => entry.id)).toEqual(['rt-1', 'rt-2']);
  });

  it('never carries places into the payload, even when the edit row still has it', () => {
    const staleRow = { id: 'rt-3', price_per_person: 50, places: 2 } as Parameters<
      typeof expandRoomTypesForSave
    >[0][number];

    const [expanded] = expandRoomTypesForSave([staleRow]);

    expect('places' in expanded).toBe(false);
  });
});

// Card #622: trip-level person types keep category + ages and are gated on a category.
describe('trip person type categories (Card #622)', () => {
  it('normalizeTripPersonsConfig keeps category and age bounds', async () => {
    const { normalizeTripPersonsConfig } =
      await import('@/app/dashboard/organisator/reizen/[id]/page');
    const [normalized] = normalizeTripPersonsConfig([
      { id: 'p1', name: 'Kinderen', category: 'child', min_age: 2, max_age: 17 },
    ]);

    expect(normalized).toMatchObject({ category: 'child', min_age: 2, max_age: 17 });
  });

  it('tripPersonsAreValid blocks a person type without category', async () => {
    const { tripPersonsAreValid } = await import('@/app/dashboard/organisator/reizen/[id]/page');

    expect(tripPersonsAreValid([{ name: 'Kind', min_age: 2, max_age: 11 }])).toBe(false);
    expect(
      tripPersonsAreValid([{ name: 'Kind', category: 'child', min_age: 2, max_age: 11 }]),
    ).toBe(true);
  });
});
