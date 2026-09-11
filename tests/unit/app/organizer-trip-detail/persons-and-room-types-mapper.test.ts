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

const {
  normalizeTripPersonsConfig,
  tripPersonsAreValid,
  roomTypePlacesAreValid,
  parseRoomTypePlaces,
  expandRoomTypesForSave,
} = await import('@/app/dashboard/organisator/reizen/[id]/page');

// Card #240 slice P6: trip-page ("reizen/[id]") person-type and room-type
// capacity mappers used by the Personen and Kamertypes editors.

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
    const persons = normalizeTripPersonsConfig([{ name: 'Volwassenen' }]);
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

describe('roomTypePlacesAreValid', () => {
  it('is true when every room type has an integer places >= 1', () => {
    expect(roomTypePlacesAreValid([{ room_type: '2-persoons', places: 2 }])).toBe(true);
  });

  it('is false when places is 0', () => {
    expect(roomTypePlacesAreValid([{ room_type: '1-persoons', places: 0 }])).toBe(false);
  });

  it('is false when places is missing', () => {
    expect(roomTypePlacesAreValid([{ room_type: '1-persoons' }])).toBe(false);
  });
});

describe('parseRoomTypePlaces', () => {
  it('passes through a valid integer', () => {
    expect(parseRoomTypePlaces(3)).toBe(3);
  });

  it('defaults an invalid or sub-1 value to 1', () => {
    expect(parseRoomTypePlaces(0)).toBe(1);
    expect(parseRoomTypePlaces(-2)).toBe(1);
    expect(parseRoomTypePlaces(undefined)).toBe(1);
    expect(parseRoomTypePlaces('not-a-number')).toBe(1);
  });
});

describe('expandRoomTypesForSave', () => {
  it('carries places (defaulted to 1) into every expanded save entry', () => {
    const expanded = expandRoomTypesForSave([
      { id: 'rt-1', all_ids: ['rt-1', 'rt-2'], price_per_person: 100, places: 2 },
    ]);

    expect(expanded).toHaveLength(2);
    expect(expanded[0]).toMatchObject({ id: 'rt-1', places: 2 });
    expect(expanded[1]).toMatchObject({ id: 'rt-2', places: 2 });
  });

  it('defaults places to 1 when the row never set it', () => {
    const [expanded] = expandRoomTypesForSave([{ id: 'rt-3', price_per_person: 50 }]);
    expect(expanded.places).toBe(1);
  });
});
