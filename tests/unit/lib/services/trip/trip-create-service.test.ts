import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mirrors the (still reiscode-named) trips_reiscode_key unique-constraint message that
// insertTripWithRetry() pattern-matches on in src/lib/services/trip/trip-create-service.ts.
const DUPLICATE_TRIP_CODE_ERROR =
  'duplicate key value violates unique constraint "trips_reiscode_key"';
const UNIQUE_VIOLATION_CODE = '23505';

interface AdminCall {
  table: string;
  op: 'select' | 'insert';
  terminal: 'single' | 'await';
  count: boolean;
  payload?: Record<string, unknown>;
  filters: Record<string, unknown>;
}

interface AdminResult {
  data?: unknown;
  error?: unknown;
  count?: number;
}

type Responder = (call: AdminCall) => AdminResult;

const calls: AdminCall[] = [];
let responses: Record<string, Responder> = {};

function keyOf(call: AdminCall): string {
  return `${call.table}:${call.op}:${call.terminal}:${call.count}`;
}

function handle(call: AdminCall): AdminResult {
  const responder = responses[keyOf(call)];
  return responder ? responder(call) : { data: null, error: null };
}

function makeChain(table: string) {
  const state: AdminCall = { table, op: 'select', terminal: 'await', count: false, filters: {} };

  const resolve = (terminal: AdminCall['terminal']) => {
    state.terminal = terminal;
    const snapshot = { ...state, filters: { ...state.filters } };
    calls.push(snapshot);
    return Promise.resolve(handle(snapshot));
  };

  const chain = {
    insert(payload: Record<string, unknown>) {
      state.op = 'insert';
      state.payload = payload;
      return chain;
    },
    select(_columns?: unknown, options?: { count?: string; head?: boolean }) {
      if (options?.count) {
        state.count = true;
      }
      return chain;
    },
    eq(column: string, value: unknown) {
      state.filters[column] = value;
      return chain;
    },
    in(column: string, value: unknown) {
      state.filters[column] = value;
      return chain;
    },
    single() {
      return resolve('single');
    },
    maybeSingle() {
      return resolve('single');
    },
    then(onFulfilled: (value: AdminResult) => unknown, onRejected?: (reason: unknown) => unknown) {
      return resolve('await').then(onFulfilled, onRejected);
    },
  };

  return chain;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => makeChain(table) }),
}));

const getLimitsMock = vi.fn();
vi.mock('@/lib/repositories/subscription-repository', () => ({
  subscriptionPlanService: {
    getLimitsForOrganizationAdmin: (...args: unknown[]) => getLimitsMock(...args),
  },
}));

const guardOrganizerMock = vi.fn();
const isOrganizerFromDifferentOrgMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', () => ({
  guardOrganizer: (...args: unknown[]) => guardOrganizerMock(...args),
  isOrganizerFromDifferentOrg: (...args: unknown[]) => isOrganizerFromDifferentOrgMock(...args),
}));

const ORG_ID = '00000000-0000-0000-0000-0000000000aa';
// checkTripLimitForOrganization() fetches start_date/end_date rows (no
// PostgREST count option) so it can count active trips by date instead of
// by the persisted `status` column — see countNonArchivedTrips().
const TRIPS_SELECT = 'trips:select:await:false';
const TRIP_SETTINGS_SELECT = 'trip_settings:select:single:false';
const TRIP_SETTINGS_INSERT = 'trip_settings:insert:single:false';
const TRIPS_INSERT = 'trips:insert:single:false';

// Mirrors trip-create-service.ts's DEFAULT_TRIP_SETTINGS.max_group_size and
// MAX_REISCODE_ATTEMPTS constants.
const DEFAULT_MAX_GROUP_SIZE = 15;
const MAX_REISCODE_ATTEMPTS = 3;

function baseFormData() {
  return {
    trip_name: 'Umrah Regres Test',
    trip_code: 'UMR_INITIAL',
    day_count: 21,
    type: 'umrah' as const,
    status: 'planned' as const,
    start_date: '2099-09-01',
    end_date: '2099-09-21',
  };
}

beforeEach(() => {
  calls.length = 0;
  responses = {
    [TRIPS_SELECT]: () => ({ data: [], error: null }),
  };
  getLimitsMock.mockReset().mockResolvedValue({ maxOrganizers: -1, maxActieveReizen: -1 });
  guardOrganizerMock.mockReset().mockResolvedValue({
    user: { authUserId: 'auth-1', dbUserId: 'user-1', role: ['organizer'], organizationId: ORG_ID },
    error: null,
    status: 200,
  });
  isOrganizerFromDifferentOrgMock.mockReset().mockReturnValue(false);
});

afterEach(() => {
  vi.clearAllMocks();
});

async function importService() {
  return import('@/lib/services/trip/trip-create-service');
}

describe('TC-TRIP-001: default trip_settings application', () => {
  it('creates default trip_settings and applies them when none exist yet (no row, no error)', async () => {
    responses[TRIP_SETTINGS_SELECT] = () => ({
      data: null,
      error: null,
    });
    responses[TRIP_SETTINGS_INSERT] = () => ({
      data: {
        max_group_size: DEFAULT_MAX_GROUP_SIZE,
        notify_on_schedule_change: true,
        show_schedule_days_before_departure: 7,
        send_survey_days_after_trip: 1,
        auto_deactivate_pilgrims_days_after_trip: 14,
      },
      error: null,
    });
    responses[TRIPS_INSERT] = (call) => ({ data: { id: 'trip-1', ...call.payload }, error: null });

    const { createTrip } = await importService();
    const result = await createTrip({
      authHeader: 'Bearer test-token',
      organizationId: ORG_ID,
      formData: baseFormData(),
    });

    expect(result.trip?.max_group_size).toBe(DEFAULT_MAX_GROUP_SIZE);
    const settingsInsert = calls.find((c) => c.table === 'trip_settings' && c.op === 'insert');
    expect(settingsInsert?.payload?.organization_id).toBe(ORG_ID);
  });

  it('falls back to the hard-coded defaults when the settings fetch fails with a different error', async () => {
    responses[TRIP_SETTINGS_SELECT] = () => ({
      data: null,
      error: { code: 'OTHER', message: 'connection reset' },
    });
    responses[TRIPS_INSERT] = (call) => ({ data: { id: 'trip-1', ...call.payload }, error: null });

    const { createTrip } = await importService();
    const result = await createTrip({
      authHeader: 'Bearer test-token',
      organizationId: ORG_ID,
      formData: baseFormData(),
    });

    expect(result.trip?.max_group_size).toBe(DEFAULT_MAX_GROUP_SIZE);
    expect(calls.some((c) => c.table === 'trip_settings' && c.op === 'insert')).toBe(false);
  });
});

const ORGANIZATION_REMINDER_DAYS = 14;
const DEFAULT_REMINDER_DAYS = 21;

describe('card #608: payment reminder days copied from the organization default', () => {
  async function createWithSettings(settings: Record<string, unknown>) {
    responses[TRIP_SETTINGS_SELECT] = () => ({ data: settings, error: null });
    responses[TRIPS_INSERT] = (call) => ({ data: { id: 'trip-1', ...call.payload }, error: null });
    const { createTrip } = await importService();
    await createTrip({
      authHeader: 'Bearer test-token',
      organizationId: ORG_ID,
      formData: baseFormData(),
    });
    return calls.find((c) => c.table === 'trips' && c.op === 'insert')?.payload;
  }

  it('copies the organization value onto the new trip', async () => {
    const payload = await createWithSettings({
      max_group_size: DEFAULT_MAX_GROUP_SIZE,
      payment_reminder_days_before_departure: ORGANIZATION_REMINDER_DAYS,
    });
    expect(payload?.payment_reminder_days_before_departure).toBe(ORGANIZATION_REMINDER_DAYS);
  });

  it('uses 21 when the organization value is null', async () => {
    const payload = await createWithSettings({
      max_group_size: DEFAULT_MAX_GROUP_SIZE,
      payment_reminder_days_before_departure: null,
    });
    expect(payload?.payment_reminder_days_before_departure).toBe(DEFAULT_REMINDER_DAYS);
  });
});

describe('TC-TRIP-006: trip_code uniqueness retry', () => {
  it('regenerates the trip_code and succeeds on the 3rd attempt', async () => {
    responses[TRIP_SETTINGS_SELECT] = () => ({
      data: {
        max_group_size: DEFAULT_MAX_GROUP_SIZE,
        notify_on_schedule_change: true,
        show_schedule_days_before_departure: 7,
        send_survey_days_after_trip: 1,
        auto_deactivate_pilgrims_days_after_trip: 14,
      },
      error: null,
    });

    let attempt = 0;
    responses[TRIPS_INSERT] = (call) => {
      attempt += 1;
      if (attempt < MAX_REISCODE_ATTEMPTS) {
        return {
          data: null,
          error: { code: UNIQUE_VIOLATION_CODE, message: DUPLICATE_TRIP_CODE_ERROR },
        };
      }
      return { data: { id: 'trip-1', ...call.payload }, error: null };
    };

    const { createTrip } = await importService();
    const formData = baseFormData();
    const result = await createTrip({
      authHeader: 'Bearer test-token',
      organizationId: ORG_ID,
      formData,
    });

    const tripInsertCalls = calls.filter((c) => c.table === 'trips' && c.op === 'insert');
    expect(tripInsertCalls).toHaveLength(MAX_REISCODE_ATTEMPTS);
    expect(result.trip?.trip_code).toMatch(/^UMR/);
    expect(result.trip?.trip_code).not.toBe(formData.trip_code);
  });

  it('does not retry on a different database error', async () => {
    responses[TRIP_SETTINGS_SELECT] = () => ({
      data: { max_group_size: DEFAULT_MAX_GROUP_SIZE },
      error: null,
    });
    responses[TRIPS_INSERT] = () => ({
      data: null,
      error: { code: '23503', message: 'violates foreign key constraint "trips_org_fkey"' },
    });

    const { createTrip } = await importService();
    await expect(
      createTrip({
        authHeader: 'Bearer test-token',
        organizationId: ORG_ID,
        formData: baseFormData(),
      }),
    ).rejects.toThrow('Database error:');

    const tripInsertCalls = calls.filter((c) => c.table === 'trips' && c.op === 'insert');
    expect(tripInsertCalls).toHaveLength(1);
  });

  it('throws after 3 consecutive duplicate-key failures', async () => {
    responses[TRIP_SETTINGS_SELECT] = () => ({
      data: {
        max_group_size: DEFAULT_MAX_GROUP_SIZE,
        notify_on_schedule_change: true,
        show_schedule_days_before_departure: 7,
        send_survey_days_after_trip: 1,
        auto_deactivate_pilgrims_days_after_trip: 14,
      },
      error: null,
    });
    responses[TRIPS_INSERT] = () => ({
      data: null,
      error: { code: UNIQUE_VIOLATION_CODE, message: DUPLICATE_TRIP_CODE_ERROR },
    });

    const { createTrip } = await importService();

    // NOTE (plan-vs-reality): the plan's spec expects the loop's trailing
    // 'Failed to create trip after multiple attempts' Error. The real retry
    // guard is `attempts + 1 < MAX_REISCODE_ATTEMPTS`, so on the 3rd
    // consecutive duplicate-key failure it takes the inner
    // `throw new Error('Database error: ...')` branch instead of falling out
    // of the while loop — the trailing throw is unreachable dead code. Not
    // fixed here (test-only mandate); flagged in the milestone report.
    await expect(
      createTrip({
        authHeader: 'Bearer test-token',
        organizationId: ORG_ID,
        formData: baseFormData(),
      }),
    ).rejects.toThrow(`Database error: ${DUPLICATE_TRIP_CODE_ERROR}`);

    const tripInsertCalls = calls.filter((c) => c.table === 'trips' && c.op === 'insert');
    expect(tripInsertCalls).toHaveLength(MAX_REISCODE_ATTEMPTS);
  });
});

describe('TC-TRIP-LIMIT: active-trip count excludes archived trips by date', () => {
  const FIXED_NOW = new Date('2026-06-06T12:00:00Z');
  const TRIP_LIMIT = 3;
  const ARCHIVED_TRIP_START_OFFSET_DAYS = -20;
  const ARCHIVED_TRIP_END_OFFSET_DAYS = -10;

  function daysFromNow(days: number): string {
    const date = new Date(FIXED_NOW);
    date.setDate(date.getDate() + days);
    return date.toISOString().split('T')[0];
  }

  // calculateTripStatus() classifies this as 'on_trip': started yesterday,
  // ends tomorrow — active regardless of what the DB `status` column says.
  function activeTripRow() {
    return { start_date: daysFromNow(-1), end_date: daysFromNow(1) };
  }

  // calculateTripStatus() classifies this as 'archived': it ended 10 days
  // ago. The persisted `status` column may still say 'planned'/'on_trip'
  // since nothing recalculates it once a trip's dates simply pass.
  function archivedTripRow() {
    return {
      start_date: daysFromNow(ARCHIVED_TRIP_START_OFFSET_DAYS),
      end_date: daysFromNow(ARCHIVED_TRIP_END_OFFSET_DAYS),
    };
  }

  function mockOrganizationTrips(trips: { start_date: string; end_date: string }[]): void {
    responses[TRIPS_SELECT] = () => ({ data: trips, error: null });
  }

  function mockSuccessfulTripSettingsAndInsert(): void {
    responses[TRIP_SETTINGS_SELECT] = () => ({
      data: {
        max_group_size: DEFAULT_MAX_GROUP_SIZE,
        notify_on_schedule_change: true,
        show_schedule_days_before_departure: 7,
        send_survey_days_after_trip: 1,
        auto_deactivate_pilgrims_days_after_trip: 14,
      },
      error: null,
    });
    responses[TRIPS_INSERT] = (call) => ({ data: { id: 'trip-1', ...call.payload }, error: null });
  }

  async function attemptCreateTrip() {
    const { createTrip } = await importService();
    return createTrip({
      authHeader: 'Bearer test-token',
      organizationId: ORG_ID,
      formData: baseFormData(),
    });
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_NOW);
    getLimitsMock.mockResolvedValue({ maxOrganizers: -1, maxActieveReizen: TRIP_LIMIT });
    mockSuccessfulTripSettingsAndInsert();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('allows 1 active + 2 archived trips under a limit of 3', async () => {
    mockOrganizationTrips([activeTripRow(), archivedTripRow(), archivedTripRow()]);

    const result = await attemptCreateTrip();

    expect(result.limitError).toBeUndefined();
    expect(result.trip).toBeDefined();
  });

  it('blocks at 3 active trips against a limit of 3', async () => {
    mockOrganizationTrips([activeTripRow(), activeTripRow(), activeTripRow()]);

    const result = await attemptCreateTrip();

    expect(result.limitError).toEqual(
      expect.objectContaining({ code: 'TRIP_LIMIT_REACHED', maxActieveReizen: TRIP_LIMIT }),
    );
    expect(result.trip).toBeUndefined();
  });

  it('allows 2 active + 1 archived trip under a limit of 3', async () => {
    mockOrganizationTrips([activeTripRow(), activeTripRow(), archivedTripRow()]);

    const result = await attemptCreateTrip();

    expect(result.limitError).toBeUndefined();
  });

  it('blocks at 3 active + 1 archived trip against a limit of 3', async () => {
    mockOrganizationTrips([activeTripRow(), activeTripRow(), activeTripRow(), archivedTripRow()]);

    const result = await attemptCreateTrip();

    expect(result.limitError).toEqual(
      expect.objectContaining({ code: 'TRIP_LIMIT_REACHED', maxActieveReizen: TRIP_LIMIT }),
    );
  });
});

describe('trip creator columns (card #511)', () => {
  const settingsRow = {
    max_group_size: DEFAULT_MAX_GROUP_SIZE,
    notify_on_schedule_change: true,
    show_schedule_days_before_departure: 7,
    send_survey_days_after_trip: 1,
    auto_deactivate_pilgrims_days_after_trip: 14,
  };

  async function create() {
    const { createTrip } = await importService();
    return createTrip({
      authHeader: 'Bearer test-token',
      organizationId: ORG_ID,
      formData: baseFormData(),
    });
  }

  it('stores the session user and the act-as flag on the trip', async () => {
    responses[TRIP_SETTINGS_SELECT] = () => ({ data: settingsRow, error: null });
    responses[TRIPS_INSERT] = (call) => ({ data: { id: 'trip-1', ...call.payload }, error: null });
    guardOrganizerMock.mockResolvedValue({
      user: {
        authUserId: 'admin-auth-1',
        dbUserId: 'admin-1',
        role: ['organizer'],
        organizationId: ORG_ID,
        actingAsAdmin: true,
      },
      error: null,
      status: 200,
    });

    await create();

    const insert = calls.find((c) => c.table === 'trips' && c.op === 'insert');
    expect(insert?.payload?.created_by_auth_user_id).toBe('admin-auth-1');
    expect(insert?.payload?.created_on_behalf_by_admin).toBe(true);
  });

  it('resolves the caller in the organisation the trip is created for (UC-PLAT-004)', async () => {
    responses[TRIP_SETTINGS_SELECT] = () => ({ data: settingsRow, error: null });
    responses[TRIPS_INSERT] = (call) => ({ data: { id: 'trip-1', ...call.payload }, error: null });

    await create();

    expect(guardOrganizerMock).toHaveBeenCalledWith('Bearer test-token', ORG_ID);
  });

  it('flags a normal organizer trip as not created on behalf of an admin', async () => {
    responses[TRIP_SETTINGS_SELECT] = () => ({ data: settingsRow, error: null });
    responses[TRIPS_INSERT] = (call) => ({ data: { id: 'trip-1', ...call.payload }, error: null });

    await create();

    const insert = calls.find((c) => c.table === 'trips' && c.op === 'insert');
    expect(insert?.payload?.created_by_auth_user_id).toBe('auth-1');
    expect(insert?.payload?.created_on_behalf_by_admin).toBe(false);
  });

  it('inserts without the creator columns while the backend migration is missing', async () => {
    responses[TRIP_SETTINGS_SELECT] = () => ({ data: settingsRow, error: null });
    responses[TRIPS_INSERT] = (call) =>
      'created_by_auth_user_id' in (call.payload ?? {})
        ? {
            data: null,
            error: { message: "Could not find the 'created_by_auth_user_id' column of 'trips'" },
          }
        : { data: { id: 'trip-1', ...call.payload }, error: null };

    const result = await create();

    expect(result.trip?.id).toBe('trip-1');
    const inserts = calls.filter((c) => c.table === 'trips' && c.op === 'insert');
    expect(inserts).toHaveLength(2);
    expect(inserts[1]?.payload).not.toHaveProperty('created_by_auth_user_id');
  });
});

describe('room count mode of a new trip (card #853)', () => {
  const MISSING = "Could not find the 'room_count_mode' column of 'trips' in the schema cache";

  async function create(mode?: 'from_bookings' | 'fixed') {
    const { createTrip } = await importService();
    const result = await createTrip({
      authHeader: 'Bearer test-token',
      organizationId: ORG_ID,
      formData: { ...baseFormData(), ...(mode ? { room_count_mode: mode } : {}) },
    });
    const inserts = calls.filter((c) => c.table === 'trips' && c.op === 'insert');
    return { result, payloads: inserts.map((insert) => insert.payload ?? {}) };
  }

  beforeEach(() => {
    responses[TRIPS_INSERT] = (call) => ({ data: { id: 'trip-1', ...call.payload }, error: null });
  });

  it.each(['from_bookings', 'fixed'] as const)('stores %s', async (mode) => {
    const { payloads } = await create(mode);
    expect(payloads).toEqual([expect.objectContaining({ room_count_mode: mode })]);
  });

  it('leaves the column to the database when the request has no mode', async () => {
    const { payloads } = await create();
    expect(payloads[0]).not.toHaveProperty('room_count_mode');
  });

  it('creates the trip without the mode while the backend has no such column', async () => {
    responses[TRIPS_INSERT] = (call) =>
      'room_count_mode' in (call.payload ?? {})
        ? { data: null, error: { message: MISSING } }
        : { data: { id: 'trip-1', ...call.payload }, error: null };

    const { result, payloads } = await create('from_bookings');

    expect(result.trip?.id).toBe('trip-1');
    expect(payloads).toHaveLength(2);
    expect(payloads[1]).not.toHaveProperty('room_count_mode');
    expect(payloads[1]).toHaveProperty('created_by_auth_user_id');
  });
});

// Card #562: a trip whose end date already passed would be archived (read-only)
// from the start, so creating it is refused.
describe('TC-TRIP-562: past end date', () => {
  it('refuses a trip whose end date lies before today', async () => {
    const { createTrip } = await importService();
    const result = await createTrip({
      authHeader: 'Bearer test-token',
      organizationId: ORG_ID,
      formData: { ...baseFormData(), start_date: '2000-01-01', end_date: '2000-01-11' },
    });

    expect(result.validationError).toBe(
      'De einddatum ligt in het verleden. Kies een einddatum vanaf vandaag.',
    );
    expect(calls.some((call) => call.table === 'trips' && call.op === 'insert')).toBe(false);
  });
});

// Card #604: the guide is optional when creating a trip.
describe('TC-TRIP-604: trip without a guide', () => {
  const GUIDE_ID = '11111111-1111-4111-8111-111111111111';
  const GUIDES_SELECT = 'guides:select:single:false';

  async function createWith(leadGuideId: string | null | undefined) {
    responses[TRIPS_INSERT] = (call) => ({ data: { id: 'trip-1', ...call.payload }, error: null });
    const { createTrip } = await importService();
    const result = await createTrip({
      authHeader: 'Bearer test-token',
      organizationId: ORG_ID,
      formData: { ...baseFormData(), lead_guide_id: leadGuideId },
    });
    const insert = calls.find((c) => c.table === 'trips' && c.op === 'insert');
    return { result, insert };
  }

  it('inserts a null lead guide when none is chosen', async () => {
    const { result, insert } = await createWith(null);

    expect(result.trip?.id).toBe('trip-1');
    expect(insert?.payload?.lead_guide_id).toBeNull();
  });

  it('inserts a null lead guide when the field is left out', async () => {
    const { insert } = await createWith(undefined);

    expect(insert?.payload?.lead_guide_id).toBeNull();
  });

  it('still stores a chosen lead guide of the organisation', async () => {
    responses[GUIDES_SELECT] = () => ({ data: { id: GUIDE_ID }, error: null });

    const { insert } = await createWith(GUIDE_ID);

    const guideLookup = calls.find((c) => c.table === 'guides');
    expect(guideLookup?.filters).toEqual({ id: GUIDE_ID, organization_id: ORG_ID });
    expect(insert?.payload?.lead_guide_id).toBe(GUIDE_ID);
  });

  it('refuses a guide that is not in the organisation', async () => {
    responses[GUIDES_SELECT] = () => ({ data: null, error: null });

    const { result, insert } = await createWith(GUIDE_ID);

    expect(result.validationError).toBe(
      'De gekozen begeleider bestaat niet in deze organisatie. Kies een andere begeleider of laat het veld leeg.',
    );
    expect(insert).toBeUndefined();
  });

  it('does not look up a guide when none is chosen', async () => {
    await createWith(null);

    expect(calls.some((c) => c.table === 'guides')).toBe(false);
  });
});

const HTTP_CONFLICT = 409;

describe('card #662: trip name (slug) conflicts', () => {
  const SETTINGS = {
    max_group_size: DEFAULT_MAX_GROUP_SIZE,
    notify_on_schedule_change: true,
    show_schedule_days_before_departure: 7,
    send_survey_days_after_trip: 1,
    auto_deactivate_pilgrims_days_after_trip: 14,
  };
  const DUPLICATE_NAME_MESSAGE = 'Er bestaat al een reis met deze naam. Kies een andere naam.';

  async function createWithInsertError(error: Record<string, unknown>) {
    responses[TRIP_SETTINGS_SELECT] = () => ({ data: SETTINGS, error: null });
    responses[TRIPS_INSERT] = () => ({ data: null, error });
    const { createTrip } = await importService();
    return createTrip({
      authHeader: 'Bearer test-token',
      organizationId: ORG_ID,
      formData: baseFormData(),
    });
  }

  it.each(['trips_slug_key', 'trips_organization_id_slug_key'])(
    'returns a 409 validation error for a unique violation on %s',
    async (constraint) => {
      const result = await createWithInsertError({
        code: '23505',
        message: `duplicate key value violates unique constraint "${constraint}"`,
      });

      expect(result.validationError).toBe(DUPLICATE_NAME_MESSAGE);
      expect(result.validationStatus).toBe(HTTP_CONFLICT);
      expect(result.trip).toBeUndefined();
      expect(calls.filter((c) => c.table === 'trips' && c.op === 'insert')).toHaveLength(1);
    },
  );

  it('still throws for an unknown database error', async () => {
    await expect(
      createWithInsertError({ code: '42P01', message: 'relation "trips" does not exist' }),
    ).rejects.toThrow('Database error: relation "trips" does not exist');
  });

  it('does not treat a unique violation on another constraint as a name conflict', async () => {
    await expect(
      createWithInsertError({
        code: '23505',
        message: 'duplicate key value violates unique constraint "trips_pkey"',
      }),
    ).rejects.toThrow('Database error');
  });

  it('keeps retrying with a new trip code on a trip_code conflict', async () => {
    let attempt = 0;
    responses[TRIP_SETTINGS_SELECT] = () => ({ data: SETTINGS, error: null });
    responses[TRIPS_INSERT] = (call) => {
      attempt++;
      return attempt === 1
        ? { data: null, error: { code: '23505', message: DUPLICATE_TRIP_CODE_ERROR } }
        : { data: { id: 'trip-1', ...call.payload }, error: null };
    };
    const { createTrip } = await importService();
    const result = await createTrip({
      authHeader: 'Bearer test-token',
      organizationId: ORG_ID,
      formData: baseFormData(),
    });

    expect(result.trip?.id).toBe('trip-1');
    expect(calls.filter((c) => c.table === 'trips' && c.op === 'insert')).toHaveLength(2);
  });
});

// Card #766: a Hajj trip is only for an organisation with the Hajj module on.
describe('trip type (card #766)', () => {
  const ORGANIZATION_SELECT = 'organizations:select:single:false';
  const MODULE_OFF_MESSAGE =
    'De Hadj-module staat uit voor deze organisatie. Een Hadj-reis aanmaken kan daarom niet.';

  function moduleFlag(enabled: boolean): void {
    responses[ORGANIZATION_SELECT] = () => ({ data: { hajj_enabled: enabled }, error: null });
  }

  async function create(type: 'umrah' | 'hajj') {
    const { createTrip } = await importService();
    return createTrip({
      authHeader: 'Bearer test-token',
      organizationId: ORG_ID,
      formData: { ...baseFormData(), type },
    });
  }

  function tripInserts() {
    return calls.filter((c) => c.table === 'trips' && c.op === 'insert');
  }

  beforeEach(() => {
    responses[TRIPS_INSERT] = (call) => ({ data: { id: 'trip-1', ...call.payload }, error: null });
  });

  it('writes the type of a Hajj trip when the module is on', async () => {
    moduleFlag(true);

    const result = await create('hajj');

    expect(result.trip).toBeDefined();
    expect(tripInserts()[0]?.payload?.type).toBe('hajj');
    const read = calls.find((c) => c.table === 'organizations');
    expect(read?.filters).toEqual({ id: ORG_ID });
  });

  it('writes an Umrah trip without reading the module flag', async () => {
    await create('umrah');

    expect(tripInserts()[0]?.payload?.type).toBe('umrah');
    expect(calls.some((c) => c.table === 'organizations')).toBe(false);
  });

  it('refuses a Hajj trip when the module is off, without writing', async () => {
    moduleFlag(false);

    const result = await create('hajj');

    expect(result).toEqual({ validationError: MODULE_OFF_MESSAGE, validationStatus: 403 });
    expect(tripInserts()).toHaveLength(0);
  });

  it('fails when the module flag cannot be read', async () => {
    responses[ORGANIZATION_SELECT] = () => ({ data: null, error: { message: 'timeout' } });

    await expect(create('hajj')).rejects.toThrow('timeout');
    expect(tripInserts()).toHaveLength(0);
  });

  it('answers the same refusal when the database refuses the module', async () => {
    moduleFlag(true);
    responses[TRIPS_INSERT] = () => ({
      data: null,
      error: { code: 'P0001', message: 'HAJJ_MODULE_DISABLED' },
    });

    const result = await create('hajj');

    expect(result).toEqual({ validationError: MODULE_OFF_MESSAGE, validationStatus: 403 });
  });
});
