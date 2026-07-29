import { afterEach, describe, expect, it, vi } from 'vitest';

const TRIP_ID = '00000000-0000-0000-0000-00000000aaaa';

function makeTripPilgrimsChain(pilgrims: Array<Record<string, unknown> | null>) {
  return {
    select: () => ({
      eq: async () => ({
        data: pilgrims.map((pilgrim) => ({ pilgrim })),
        error: null,
      }),
    }),
  };
}

function mockSupabaseWithPilgrims(pilgrims: Array<Record<string, unknown> | null>) {
  vi.doMock('@/lib/supabase/admin', () => ({
    getSupabaseAdmin: vi.fn(() => ({
      from: (table: string) => {
        if (table === 'trip_pilgrims') {
          return makeTripPilgrimsChain(pilgrims);
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    })),
  }));
}

afterEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

describe('getMedicalNeedsForTrip', () => {
  it('parses a single-item JSON array into one clean category', async () => {
    mockSupabaseWithPilgrims([
      { id: 'p1', medical_conditions: '["hoge bloeddruk"]', wheelchair: false },
    ]);
    const { getMedicalNeedsForTrip } =
      await import('@/lib/services/trip/trip-medical-needs-service');

    const result = await getMedicalNeedsForTrip(TRIP_ID);

    expect(result?.medicalConditions).toEqual([
      { condition: 'Hoge bloeddruk', count: 1, percentage: 100 },
    ]);
  });

  it('parses a multi-item JSON array into separate clean categories', async () => {
    mockSupabaseWithPilgrims([
      {
        id: 'p1',
        medical_conditions: '["Astma / COPD / Bronchitis","Diabetes Type 2"]',
        wheelchair: false,
      },
    ]);
    const { getMedicalNeedsForTrip } =
      await import('@/lib/services/trip/trip-medical-needs-service');

    const result = await getMedicalNeedsForTrip(TRIP_ID);

    const conditions = result?.medicalConditions.map((item) => item.condition) ?? [];
    expect(conditions).toEqual(
      expect.arrayContaining(['Astma / copd / bronchitis', 'Diabetes type 2']),
    );
    for (const condition of conditions) {
      expect(condition).not.toMatch(/[[\]"]/);
    }
  });

  it('splits plain free text with comma separators into separate categories', async () => {
    mockSupabaseWithPilgrims([
      { id: 'p1', medical_conditions: 'Diabetes, Hoge bloeddruk', wheelchair: false },
    ]);
    const { getMedicalNeedsForTrip } =
      await import('@/lib/services/trip/trip-medical-needs-service');

    const result = await getMedicalNeedsForTrip(TRIP_ID);

    const conditions = result?.medicalConditions.map((item) => item.condition) ?? [];
    expect(conditions).toEqual(expect.arrayContaining(['Diabetes', 'Hoge bloeddruk']));
  });

  it('ignores pilgrims with null or empty medical_conditions', async () => {
    mockSupabaseWithPilgrims([
      { id: 'p1', medical_conditions: null, wheelchair: false },
      { id: 'p2', medical_conditions: '', wheelchair: false },
    ]);
    const { getMedicalNeedsForTrip } =
      await import('@/lib/services/trip/trip-medical-needs-service');

    const result = await getMedicalNeedsForTrip(TRIP_ID);

    expect(result?.medicalConditions).toEqual([]);
    expect(result?.totalPilgrims).toBe(2);
  });

  it('falls back gracefully on a malformed JSON-ish string instead of throwing', async () => {
    mockSupabaseWithPilgrims([
      { id: 'p1', medical_conditions: '[Diabetes, Astma', wheelchair: false },
    ]);
    const { getMedicalNeedsForTrip } =
      await import('@/lib/services/trip/trip-medical-needs-service');

    const result = await getMedicalNeedsForTrip(TRIP_ID);

    expect(result?.medicalConditions.length).toBeGreaterThan(0);
  });

  it('aggregates counts correctly across multiple pilgrims sharing a condition', async () => {
    mockSupabaseWithPilgrims([
      { id: 'p1', medical_conditions: '["Diabetes Type 2"]', wheelchair: false },
      { id: 'p2', medical_conditions: 'diabetes type 2', wheelchair: false },
      { id: 'p3', medical_conditions: '["Hoge bloeddruk"]', wheelchair: false },
    ]);
    const { getMedicalNeedsForTrip } =
      await import('@/lib/services/trip/trip-medical-needs-service');

    const result = await getMedicalNeedsForTrip(TRIP_ID);

    const diabetes = result?.medicalConditions.find((item) => item.condition === 'Diabetes type 2');
    const bloeddruk = result?.medicalConditions.find((item) => item.condition === 'Hoge bloeddruk');
    expect(diabetes?.count).toBe(2);
    expect(bloeddruk?.count).toBe(1);
    expect(result?.totalPilgrims).toBe(3);
  });
});
