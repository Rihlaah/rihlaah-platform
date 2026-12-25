import { describe, expect, it } from 'vitest';

import { tripFormDataSchema } from '@/lib/validations/trip.schema';

const GUIDE_ID = '11111111-1111-4111-8111-111111111111';

function formData(overrides: Record<string, unknown> = {}) {
  return {
    trip_name: 'Umrah december',
    trip_code: 'UMR20991201ABC',
    day_count: 14,
    start_date: '2099-12-01',
    end_date: '2099-12-14',
    ...overrides,
  };
}

// Card #604: a trip may be created without a guide.
describe('tripFormDataSchema lead_guide_id', () => {
  it('accepts a trip without a guide', () => {
    expect(tripFormDataSchema.safeParse(formData()).success).toBe(true);
  });

  it('accepts a null guide', () => {
    expect(tripFormDataSchema.safeParse(formData({ lead_guide_id: null })).success).toBe(true);
  });

  it('accepts a guide id', () => {
    expect(tripFormDataSchema.safeParse(formData({ lead_guide_id: GUIDE_ID })).success).toBe(true);
  });

  it('refuses an invalid guide id', () => {
    const result = tripFormDataSchema.safeParse(formData({ lead_guide_id: 'not-a-guide' }));
    expect(result.success).toBe(false);
  });

  it('refuses an empty-string guide id (the wizard sends null)', () => {
    expect(tripFormDataSchema.safeParse(formData({ lead_guide_id: '' })).success).toBe(false);
  });
});

// Card #766: the type is chosen at creation; Umrah when the client sends none.
describe('tripFormDataSchema type', () => {
  it('defaults to umrah', () => {
    const result = tripFormDataSchema.safeParse(formData());
    expect(result.success && result.data.type).toBe('umrah');
  });

  it.each(['umrah', 'hajj'])('keeps %s', (type) => {
    const result = tripFormDataSchema.safeParse(formData({ type }));
    expect(result.success && result.data.type).toBe(type);
  });

  it('refuses any other type', () => {
    expect(tripFormDataSchema.safeParse(formData({ type: 'holiday' })).success).toBe(false);
  });
});
