import { describe, expect, it } from 'vitest';

import {
  createHajjPackageInputSchema,
  hajjPackageStatusSchema,
} from '@/lib/validations/hajj-package.schema';

// Card #765: one schema for the package form and for the API routes.

const schema = createHajjPackageInputSchema((key) => key);
// Longer than every text field of the form allows.
const LONG_TEXT = 'x'.padEnd(1000, 'x');
const TRIP_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const FORM = {
  name: 'Comfort',
  nusukPackageName: 'Nusuk Gold',
  category: 'Mina B',
  roomTypes: ['2-persoons', '4-persoons'],
  tripId: TRIP_ID,
  sortOrder: '2',
};

function errorsOf(input: unknown): Record<string, string[] | undefined> {
  const result = schema.safeParse(input);
  return result.success ? {} : result.error.flatten().fieldErrors;
}

describe('hajj package input', () => {
  it('accepts a filled form and turns the order into a number', () => {
    expect(schema.parse(FORM)).toEqual({ ...FORM, sortOrder: 2 });
  });

  it('turns blank optional fields into null and a blank order into 0', () => {
    const parsed = schema.parse({
      ...FORM,
      name: '  Comfort  ',
      nusukPackageName: '  ',
      category: '',
      tripId: '',
      sortOrder: '',
    });

    expect(parsed).toMatchObject({
      name: 'Comfort',
      nusukPackageName: null,
      category: null,
      tripId: null,
      sortOrder: 0,
    });
  });

  it('requires a name', () => {
    expect(errorsOf({ ...FORM, name: '   ' })).toEqual({ name: ['name'] });
  });

  it('requires at least one room type', () => {
    expect(errorsOf({ ...FORM, roomTypes: [] })).toEqual({ roomTypes: ['roomTypes'] });
  });

  it('refuses a room type outside 1 to 4 persons', () => {
    expect(errorsOf({ ...FORM, roomTypes: ['5-persoons'] })).toEqual({ roomTypes: ['roomTypes'] });
  });

  it('keeps each room type once, smallest first', () => {
    const parsed = schema.parse({ ...FORM, roomTypes: ['4-persoons', '1-persoons', '4-persoons'] });

    expect(parsed.roomTypes).toEqual(['1-persoons', '4-persoons']);
  });

  it.each(['-1', '1.5', 'x', '10000'])('refuses the order %s', (sortOrder) => {
    expect(errorsOf({ ...FORM, sortOrder })).toEqual({ sortOrder: ['sortOrder'] });
  });

  it('refuses a trip that is not an id and texts that are too long', () => {
    const errors = errorsOf({
      ...FORM,
      tripId: 'abc',
      nusukPackageName: LONG_TEXT,
      category: LONG_TEXT,
    });

    expect(errors).toEqual({
      tripId: ['trip'],
      nusukPackageName: ['nusukPackageName'],
      category: ['category'],
    });
  });

  it('refuses a key the form does not know', () => {
    expect(schema.safeParse({ ...FORM, organization_id: 'other' }).success).toBe(false);
    expect(schema.safeParse({ ...FORM, details: {} }).success).toBe(false);
  });
});

describe('hajj package status', () => {
  it('accepts only the active switch', () => {
    expect(hajjPackageStatusSchema.parse({ isActive: false })).toEqual({ isActive: false });
    expect(hajjPackageStatusSchema.safeParse({ isActive: 'no' }).success).toBe(false);
    expect(hajjPackageStatusSchema.safeParse({ isActive: true, name: 'x' }).success).toBe(false);
  });
});
