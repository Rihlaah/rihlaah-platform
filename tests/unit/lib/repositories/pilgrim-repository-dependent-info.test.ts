import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ── Browser Supabase client fake ─────────────────────────────────────────────
// getDependentInfo / getDependentLabelsByPilgrimIds read via the browser
// client (`@/lib/supabase/client`). Each test queues one query-builder
// result per `supabase.from(...)` call the function under test makes.

interface QueryResult {
  data: unknown;
  error: unknown;
}

// Mimics the chainable + thenable shape of a Supabase PostgrestFilterBuilder:
// every filter method returns the same builder, and awaiting the builder
// itself (without calling .maybeSingle()) resolves to `result`.
function makeQueryBuilder(result: QueryResult) {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    in: vi.fn(() => builder),
    order: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
    then: (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return builder;
}

const fromMock = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: (table: string) => fromMock(table) },
}));

beforeEach(() => {
  fromMock.mockReset();
});

async function importService() {
  return import('@/lib/repositories/pilgrim-repository');
}

describe('pilgrimService.getDependentInfo', () => {
  it('returns null when the pilgrim has no booking_pilgrims row', async () => {
    fromMock.mockReturnValueOnce(makeQueryBuilder({ data: null, error: null }));
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentInfo('pilgrim-1');

    expect(result).toBeNull();
  });

  it('returns null when the pilgrim is the main booker (unchanged UI)', async () => {
    fromMock.mockReturnValueOnce(
      makeQueryBuilder({
        data: { booking_id: 'b1', type: 'main', person_type_label: null },
        error: null,
      }),
    );
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentInfo('pilgrim-1');

    expect(result).toBeNull();
  });

  it('returns the person type label and main booker for a dependent pilgrim', async () => {
    fromMock
      .mockReturnValueOnce(
        makeQueryBuilder({
          data: { booking_id: 'b1', type: 'additional', person_type_label: 'Baby' },
          error: null,
        }),
      )
      .mockReturnValueOnce(
        makeQueryBuilder({ data: { first_name: 'Zahra', last_name: 'El Amrani' }, error: null }),
      );
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentInfo('pilgrim-2');

    expect(result).toEqual({
      personTypeLabel: 'Baby',
      mainBooker: { first_name: 'Zahra', last_name: 'El Amrani' },
    });
  });

  it('returns a null main booker when the main-booker row cannot be found', async () => {
    fromMock
      .mockReturnValueOnce(
        makeQueryBuilder({
          data: { booking_id: 'b1', type: 'additional', person_type_label: 'Kind' },
          error: null,
        }),
      )
      .mockReturnValueOnce(makeQueryBuilder({ data: null, error: null }));
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentInfo('pilgrim-3');

    expect(result).toEqual({ personTypeLabel: 'Kind', mainBooker: null });
  });

  it('fails soft (returns null, does not throw) when the lookup errors', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    fromMock.mockReturnValueOnce(makeQueryBuilder({ data: null, error: new Error('boom') }));
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentInfo('pilgrim-4');

    expect(result).toBeNull();
    expect(consoleErrorSpy).toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });
});

describe('pilgrimService.getDependentLabelsByPilgrimIds', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns an empty map for an empty pilgrim id list without querying', async () => {
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentLabelsByPilgrimIds([]);

    expect(result.size).toBe(0);
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('maps dependents to their person_type_label and excludes the main booker', async () => {
    fromMock.mockReturnValueOnce(
      makeQueryBuilder({
        data: [
          { pilgrim_id: 'main-1', type: 'main', person_type_label: null, created_at: '2026-01-01' },
          {
            pilgrim_id: 'dep-1',
            type: 'additional',
            person_type_label: 'Baby',
            created_at: '2026-01-01',
          },
          {
            pilgrim_id: 'dep-2',
            type: 'additional',
            person_type_label: null,
            created_at: '2026-01-01',
          },
        ],
        error: null,
      }),
    );
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentLabelsByPilgrimIds([
      'main-1',
      'dep-1',
      'dep-2',
    ]);

    expect(result.has('main-1')).toBe(false);
    expect(result.get('dep-1')).toBe('Baby');
    expect(result.get('dep-2')).toBeNull();
  });

  it('keeps only the most recent booking_pilgrims row per pilgrim', async () => {
    fromMock.mockReturnValueOnce(
      makeQueryBuilder({
        data: [
          // Rows arrive newest-first (matches the query's created_at desc order).
          { pilgrim_id: 'p1', type: 'main', person_type_label: null, created_at: '2026-02-01' },
          {
            pilgrim_id: 'p1',
            type: 'additional',
            person_type_label: 'Kind',
            created_at: '2026-01-01',
          },
        ],
        error: null,
      }),
    );
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentLabelsByPilgrimIds(['p1']);

    expect(result.has('p1')).toBe(false);
  });

  it('returns an empty map when the query errors', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fromMock.mockReturnValueOnce(makeQueryBuilder({ data: null, error: new Error('boom') }));
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentLabelsByPilgrimIds(['p1']);

    expect(result.size).toBe(0);
  });
});
