import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mapPersonTypeLabelToDependentLabel } from '@/lib/utils/dependent-pilgrim-label';

// ── Browser Supabase client fake ─────────────────────────────────────────────
// getDependentInfo / getDependentLabelsByPilgrimIds read via the browser
// client (`@/lib/supabase/client`). Each test queues one query-builder
// result per `supabase.from(...)` call the function under test makes, in
// call order.
//
// Dependent test (matches the mobile-app rule): a booking_pilgrims row with
// type != 'main' is only a CANDIDATE — person_type_label is a pricing
// category (adult co-travelers are type='additional' + label 'Volwassenen'
// with their own account), not a dependent marker. The actual test is:
//   sharesAuth = own.auth_user_id != null && own.auth_user_id == main.auth_user_id
//   unclaimedChild = own.auth_user_id == null && label contains 'baby'/'kind'
//   isDependent = sharesAuth || unclaimedChild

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

  it('returns null for an adult co-traveler with their own (different) auth account', async () => {
    fromMock
      .mockReturnValueOnce(
        // own booking_pilgrims row: additional, priced as an adult
        makeQueryBuilder({
          data: { booking_id: 'b1', type: 'additional', person_type_label: 'Volwassenen' },
          error: null,
        }),
      )
      .mockReturnValueOnce(
        // own pilgrims.auth_user_id
        makeQueryBuilder({ data: { auth_user_id: 'auth-own' }, error: null }),
      )
      .mockReturnValueOnce(
        // main booking_pilgrims row (same booking)
        makeQueryBuilder({
          data: { pilgrim_id: 'main-pilgrim', first_name: 'Ahmed', last_name: 'Al-Hassan' },
          error: null,
        }),
      )
      .mockReturnValueOnce(
        // main pilgrim's auth_user_id — different from own
        makeQueryBuilder({ data: { auth_user_id: 'auth-main' }, error: null }),
      );
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentInfo('pilgrim-co-traveler');

    expect(result).toBeNull();
  });

  it("returns Afhankelijke for a dependent adult sharing the main booker's auth account", async () => {
    fromMock
      .mockReturnValueOnce(
        makeQueryBuilder({
          data: { booking_id: 'b1', type: 'additional', person_type_label: 'Volwassenen' },
          error: null,
        }),
      )
      .mockReturnValueOnce(makeQueryBuilder({ data: { auth_user_id: 'auth-shared' }, error: null }))
      .mockReturnValueOnce(
        makeQueryBuilder({
          data: { pilgrim_id: 'main-pilgrim', first_name: 'Zahra', last_name: 'El Amrani' },
          error: null,
        }),
      )
      .mockReturnValueOnce(
        makeQueryBuilder({ data: { auth_user_id: 'auth-shared' }, error: null }),
      );
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentInfo('pilgrim-dependent-adult');

    expect(result).toEqual({
      personTypeLabel: 'Volwassenen',
      mainBooker: { first_name: 'Zahra', last_name: 'El Amrani' },
    });
    expect(mapPersonTypeLabelToDependentLabel(result?.personTypeLabel)).toBe('Afhankelijke');
  });

  it('returns Baby for a baby with no auth account yet, without a second auth lookup', async () => {
    fromMock
      .mockReturnValueOnce(
        makeQueryBuilder({
          data: { booking_id: 'b1', type: 'additional', person_type_label: 'Baby' },
          error: null,
        }),
      )
      .mockReturnValueOnce(makeQueryBuilder({ data: { auth_user_id: null }, error: null }))
      .mockReturnValueOnce(
        makeQueryBuilder({
          data: { pilgrim_id: 'main-pilgrim', first_name: 'Zahra', last_name: 'El Amrani' },
          error: null,
        }),
      );
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentInfo('pilgrim-baby');

    expect(result).toEqual({
      personTypeLabel: 'Baby',
      mainBooker: { first_name: 'Zahra', last_name: 'El Amrani' },
    });
    expect(mapPersonTypeLabelToDependentLabel(result?.personTypeLabel)).toBe('Baby');
    // own auth is null -> the shared-auth branch is skipped, so no 4th call.
    const EXPECTED_CALLS_WHEN_OWN_AUTH_IS_NULL = 3;
    expect(fromMock).toHaveBeenCalledTimes(EXPECTED_CALLS_WHEN_OWN_AUTH_IS_NULL);
  });

  it('returns null for an unclaimed adult (no auth, non-child label) — safe default', async () => {
    fromMock
      .mockReturnValueOnce(
        makeQueryBuilder({
          data: { booking_id: 'b1', type: 'additional', person_type_label: 'Volwassenen' },
          error: null,
        }),
      )
      .mockReturnValueOnce(makeQueryBuilder({ data: { auth_user_id: null }, error: null }))
      .mockReturnValueOnce(makeQueryBuilder({ data: null, error: null }));
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentInfo('pilgrim-unclaimed-adult');

    expect(result).toBeNull();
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

  it('applies the shared-auth / unclaimed-child rule per pilgrim across two bookings', async () => {
    fromMock
      .mockReturnValueOnce(
        // latest booking_pilgrims row per pilgrim
        makeQueryBuilder({
          data: [
            { pilgrim_id: 'main-1', booking_id: 'b1', type: 'main', person_type_label: null },
            {
              pilgrim_id: 'dep-baby',
              booking_id: 'b1',
              type: 'additional',
              person_type_label: 'Baby',
            },
            {
              pilgrim_id: 'dep-adult-shared',
              booking_id: 'b1',
              type: 'additional',
              person_type_label: 'Volwassenen',
            },
            {
              pilgrim_id: 'co-traveler-own-auth',
              booking_id: 'b2',
              type: 'additional',
              person_type_label: 'Volwassenen',
            },
          ],
          error: null,
        }),
      )
      .mockReturnValueOnce(
        // main pilgrim_id per booking
        makeQueryBuilder({
          data: [
            { booking_id: 'b1', pilgrim_id: 'main-pilgrim-b1' },
            { booking_id: 'b2', pilgrim_id: 'main-pilgrim-b2' },
          ],
          error: null,
        }),
      )
      .mockReturnValueOnce(
        // auth_user_id for every own + main pilgrim involved
        makeQueryBuilder({
          data: [
            { id: 'dep-baby', auth_user_id: null },
            { id: 'dep-adult-shared', auth_user_id: 'auth-shared' },
            { id: 'co-traveler-own-auth', auth_user_id: 'auth-own' },
            { id: 'main-pilgrim-b1', auth_user_id: 'auth-shared' },
            { id: 'main-pilgrim-b2', auth_user_id: 'auth-main-b2' },
          ],
          error: null,
        }),
      );
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentLabelsByPilgrimIds([
      'main-1',
      'dep-baby',
      'dep-adult-shared',
      'co-traveler-own-auth',
    ]);

    expect(result.has('main-1')).toBe(false);
    expect(result.get('dep-baby')).toBe('Baby');
    expect(result.get('dep-adult-shared')).toBe('Volwassenen');
    expect(result.has('co-traveler-own-auth')).toBe(false);
  });

  it('keeps only the most recent booking_pilgrims row per pilgrim', async () => {
    fromMock.mockReturnValueOnce(
      makeQueryBuilder({
        data: [
          // Rows arrive newest-first (matches the query's created_at desc order).
          { pilgrim_id: 'p1', booking_id: 'b1', type: 'main', person_type_label: null },
          { pilgrim_id: 'p1', booking_id: 'b0', type: 'additional', person_type_label: 'Kind' },
        ],
        error: null,
      }),
    );
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentLabelsByPilgrimIds(['p1']);

    // Most recent row is type 'main' -> not even a candidate, and no
    // further queries are made (no candidates left).
    expect(result.has('p1')).toBe(false);
    expect(fromMock).toHaveBeenCalledTimes(1);
  });

  it('returns an empty map when the initial query errors', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fromMock.mockReturnValueOnce(makeQueryBuilder({ data: null, error: new Error('boom') }));
    const { pilgrimService } = await importService();

    const result = await pilgrimService.getDependentLabelsByPilgrimIds(['p1']);

    expect(result.size).toBe(0);
  });
});
