import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { VisaBoardRow } from '@/lib/types/visa-board';

interface ExistingAlertFixture {
  id: string;
  message: string;
  action_link: string | null;
}

const TRIP_ACTION_LINK = '/dashboard/organisator/visumbord?trip=trip-1';
const PREFIX = 'Voor pelgrim Aisha Khan is de visumstatus niet in orde voor reis: Hajj 2026. ';

let rowsFixture: VisaBoardRow[] = [];
let boardError: { message: string } | null = null;
let existingAlerts = new Map<string, ExistingAlertFixture>();
let failingPilgrimIds = new Set<string>();
let boardCalls: [string, ...unknown[]][] = [];

// Card #297 (PLAT-225): alerts are raised through rpc_raise_org_alert.
const raiseAlertMock = vi.fn(async (_procedure: string, _args: Record<string, unknown>) => ({
  data: 'alert-new',
  error: null,
}));
const updateMock = vi.fn((_payload: Record<string, unknown>, _id: string) => undefined);

function alertKey(tripId: string, pilgrimId: string): string {
  return `${tripId}:${pilgrimId}`;
}

function boardChain() {
  const chain = {
    gt: (...args: unknown[]) => {
      boardCalls.push(['gt', ...args]);
      return chain;
    },
    lte: (...args: unknown[]) => {
      boardCalls.push(['lte', ...args]);
      return chain;
    },
    then: (resolve: (value: { data: VisaBoardRow[] | null; error: unknown }) => void) =>
      resolve(boardError ? { data: null, error: boardError } : { data: rowsFixture, error: null }),
  };
  return chain;
}

function alertsSelectChain() {
  const filters: Record<string, unknown> = {};
  const chain = {
    eq: (column: string, value: unknown) => {
      filters[column] = value;
      return chain;
    },
    maybeSingle: async () => {
      const pilgrimId = filters.pilgrim_id as string;
      if (failingPilgrimIds.has(pilgrimId)) {
        throw new Error('boom');
      }
      const found = existingAlerts.get(alertKey(filters.trip_id as string, pilgrimId));
      return { data: found ?? null, error: null };
    },
  };
  return chain;
}

function alertsUpdateChain(payload: Record<string, unknown>) {
  return {
    eq: async (_column: string, id: string) => {
      updateMock(payload, id);
      return { error: null };
    },
  };
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      if (table === 'visa_board') {
        return { select: () => boardChain() };
      }
      if (table === 'org_alerts') {
        return {
          select: () => alertsSelectChain(),
          update: alertsUpdateChain,
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
    rpc: raiseAlertMock,
  }),
}));

const FIXED_NOW = new Date('2026-06-06T12:00:00Z');
const WINDOW_DAYS = 14;
const TRIP_STARTS_IN_DAYS = 5;
const TRIP_ENDS_IN_DAYS = 20;

function daysFromNow(days: number): string {
  const date = new Date(FIXED_NOW);
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}

function makeRow(overrides: Partial<VisaBoardRow> = {}): VisaBoardRow {
  return {
    trip_id: 'trip-1',
    trip_name: 'Hajj 2026',
    trip_start_date: daysFromNow(TRIP_STARTS_IN_DAYS),
    trip_end_date: daysFromNow(TRIP_ENDS_IN_DAYS),
    organization_id: 'org-1',
    trip_pilgrim_id: 'tp-1',
    pilgrim_id: 'pilgrim-1',
    first_name: 'Aisha',
    last_name: 'Khan',
    visa_status: 'to_request',
    visa_requested_at: null,
    visa_status_changed_at: null,
    linked_visa_id: null,
    linked_visa_expiry_date: null,
    linked_visa_number: null,
    linked_visa_document_id: null,
    candidate_visa_id: null,
    candidate_visa_expiry_date: null,
    candidate_visa_number: null,
    candidate_visa_document_id: null,
    latest_visa_expiry_date: null,
    previous_rejection_trip_name: null,
    previous_rejection_at: null,
    board_column: 'to_request',
    hint_code: null,
    document_missing: false,
    ...overrides,
  };
}

function seedExistingAlert(row: VisaBoardRow, message: string, actionLink: string | null) {
  existingAlerts.set(alertKey(row.trip_id, row.pilgrim_id), {
    id: `alert-${row.pilgrim_id}`,
    message,
    action_link: actionLink,
  });
}

async function runChecker() {
  const { checkVisaRequirements } = await import('@/lib/services/cron/visa-requirements-checker');
  return checkVisaRequirements();
}

function insertedMessage(): string {
  return (raiseAlertMock.mock.calls[0][1] as { p_message: string }).p_message;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FIXED_NOW);
  rowsFixture = [];
  boardError = null;
  existingAlerts = new Map();
  failingPilgrimIds = new Set();
  boardCalls = [];
  raiseAlertMock.mockClear();
  updateMock.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('visa board query window', () => {
  it('excludes trips starting today and looks 14 days ahead', async () => {
    const { buildDateWindow } = await import('@/lib/services/cron/cron-date-utils');
    const { todayString, futureString } = buildDateWindow(WINDOW_DAYS);

    await runChecker();

    expect(boardCalls).toEqual([
      ['gt', 'trip_start_date', todayString],
      ['lte', 'trip_start_date', futureString],
    ]);
  });

  it('returns a failure result when the board cannot be fetched', async () => {
    boardError = { message: 'db down' };

    const result = await runChecker();

    expect(result).toEqual({
      success: false,
      error: 'Failed to fetch visa board',
      alertsCreated: 0,
    });
  });
});

describe('alert message per board state', () => {
  const cases: [string, Partial<VisaBoardRow>, string][] = [
    ['to_request without hint', {}, 'Visum nog niet aangevraagd'],
    ['previous_visa_expired', { hint_code: 'previous_visa_expired' }, 'Visum nog niet aangevraagd'],
    [
      'candidate_visa',
      { hint_code: 'candidate_visa', candidate_visa_expiry_date: '2027-03-09' },
      'Mogelijk geldig visum t/m 09-03-2027 nog niet gevalideerd',
    ],
    [
      'previous_visa_expires_during_trip',
      { hint_code: 'previous_visa_expires_during_trip', latest_visa_expiry_date: '2026-06-15' },
      'Vorig visum verloopt tijdens de reis (15-06-2026)',
    ],
    [
      'visa_no_longer_covers',
      {
        hint_code: 'visa_no_longer_covers',
        board_column: 'to_request',
        linked_visa_expiry_date: '2026-06-10',
      },
      'Goedgekeurd visum dekt de reis niet meer (verloopt 10-06-2026)',
    ],
    ['rejected', { hint_code: 'rejected', visa_status: 'rejected' }, 'Visum afgewezen'],
    [
      'requested',
      { board_column: 'requested', visa_status: 'requested' },
      'Visum aangevraagd, nog niet goedgekeurd',
    ],
    [
      'approved with missing document',
      { board_column: 'approved', visa_status: 'approved', document_missing: true },
      'Visumdocument ontbreekt',
    ],
  ];

  it.each(cases)('builds the issue text for %s', async (_label, overrides, issue) => {
    rowsFixture = [makeRow(overrides)];

    const result = await runChecker();

    expect(result.alertsCreated).toBe(1);
    expect(insertedMessage()).toBe(`${PREFIX}${issue}.`);
  });

  it('ends every alert message with exactly one period', async () => {
    const { buildVisaAlertMessage } = await import('@/lib/services/cron/visa-requirements-checker');
    const row = makeRow();

    expect(buildVisaAlertMessage(row, 'Visum afgewezen')).toBe(`${PREFIX}Visum afgewezen.`);
    expect(buildVisaAlertMessage(row, 'Visum afgewezen.')).toBe(`${PREFIX}Visum afgewezen.`);
  });

  it('creates no alert for an approved pilgrim whose document is present', async () => {
    rowsFixture = [makeRow({ board_column: 'approved', visa_status: 'approved' })];

    const result = await runChecker();

    expect(result.alertsCreated).toBe(0);
    expect(raiseAlertMock).not.toHaveBeenCalled();
  });
});

describe('alert insert payload', () => {
  it('uses the row organization, the visa board link and the shared constants', async () => {
    rowsFixture = [makeRow({ organization_id: 'org-42' })];

    await runChecker();

    expect(raiseAlertMock).toHaveBeenCalledWith('rpc_raise_org_alert', {
      p_organization_id: 'org-42',
      p_trip_id: 'trip-1',
      p_booking_id: null,
      p_pilgrim_id: 'pilgrim-1',
      p_category: 'documentation',
      p_urgency: 'high',
      p_title: 'Visum ontbreekt of ongeldig',
      p_message: `${PREFIX}Visum nog niet aangevraagd.`,
      p_action_link: TRIP_ACTION_LINK,
    });
  });
});

describe('deduplication and refresh', () => {
  it('skips an open alert whose message and link are unchanged', async () => {
    const row = makeRow();
    rowsFixture = [row];
    seedExistingAlert(row, `${PREFIX}Visum nog niet aangevraagd.`, TRIP_ACTION_LINK);

    const result = await runChecker();

    expect(result.alertsSkipped).toBe(1);
    expect(raiseAlertMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('refreshes the message and link of an open alert that changed', async () => {
    const row = makeRow({ hint_code: 'rejected', visa_status: 'rejected' });
    rowsFixture = [row];
    seedExistingAlert(row, 'old message', '/dashboard/organisator/pelgrims/pilgrim-1');

    const result = await runChecker();

    expect(result.alertsUpdated).toBe(1);
    expect(result.alertsCreated).toBe(0);
    expect(raiseAlertMock).not.toHaveBeenCalled();
    expect(updateMock).toHaveBeenCalledWith(
      { message: `${PREFIX}Visum afgewezen.`, action_link: TRIP_ACTION_LINK },
      'alert-pilgrim-1',
    );
  });

  it('refreshes an open alert that still lacks the trailing period, then leaves it alone', async () => {
    const row = makeRow();
    rowsFixture = [row];
    seedExistingAlert(row, `${PREFIX}Visum nog niet aangevraagd`, TRIP_ACTION_LINK);

    const first = await runChecker();
    expect(first.alertsUpdated).toBe(1);
    expect(updateMock).toHaveBeenCalledWith(
      { message: `${PREFIX}Visum nog niet aangevraagd.`, action_link: TRIP_ACTION_LINK },
      'alert-pilgrim-1',
    );

    seedExistingAlert(row, `${PREFIX}Visum nog niet aangevraagd.`, TRIP_ACTION_LINK);
    updateMock.mockClear();
    const second = await runChecker();
    expect(second.alertsSkipped).toBe(1);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('refreshes an alert whose link points at the old pilgrim page', async () => {
    const row = makeRow();
    rowsFixture = [row];
    seedExistingAlert(row, `${PREFIX}Visum nog niet aangevraagd.`, '/old');

    const result = await runChecker();

    expect(result.alertsUpdated).toBe(1);
  });
});

describe('auto-resolve', () => {
  it('resolves the open alert when the pilgrim is in order', async () => {
    const row = makeRow({ board_column: 'approved', visa_status: 'approved' });
    rowsFixture = [row];
    seedExistingAlert(row, 'stale', TRIP_ACTION_LINK);

    const result = await runChecker();

    expect(result.alertsResolved).toBe(1);
    expect(updateMock).toHaveBeenCalledWith(
      { is_resolved: true, resolved_at: FIXED_NOW.toISOString() },
      'alert-pilgrim-1',
    );
  });

  it('does nothing when the pilgrim is in order and has no open alert', async () => {
    rowsFixture = [makeRow({ board_column: 'approved', visa_status: 'approved' })];

    const result = await runChecker();

    expect(result.alertsResolved).toBe(0);
    expect(updateMock).not.toHaveBeenCalled();
    expect(raiseAlertMock).not.toHaveBeenCalled();
  });
});

describe('resilience and counters', () => {
  it('keeps processing other rows when one row throws', async () => {
    rowsFixture = [makeRow({ pilgrim_id: 'broken' }), makeRow({ pilgrim_id: 'fine' })];
    failingPilgrimIds = new Set(['broken']);

    const result = await runChecker();

    expect(result.success).toBe(true);
    expect(result.alertsCreated).toBe(1);
    expect(raiseAlertMock).toHaveBeenCalledTimes(1);
  });

  it('reports counters that add up over the checked rows', async () => {
    const skipped = makeRow({ pilgrim_id: 'p-skip' });
    const updated = makeRow({ pilgrim_id: 'p-update' });
    const resolved = makeRow({
      pilgrim_id: 'p-resolve',
      board_column: 'approved',
      visa_status: 'approved',
    });
    const ignored = makeRow({
      pilgrim_id: 'p-ignore',
      board_column: 'approved',
      visa_status: 'approved',
    });
    const created = makeRow({ pilgrim_id: 'p-create' });
    rowsFixture = [skipped, updated, resolved, ignored, created];
    seedExistingAlert(skipped, `${PREFIX}Visum nog niet aangevraagd.`, TRIP_ACTION_LINK);
    seedExistingAlert(updated, 'old', TRIP_ACTION_LINK);
    seedExistingAlert(resolved, 'old', TRIP_ACTION_LINK);

    const result = await runChecker();

    expect(result).toEqual({
      success: true,
      alertsCreated: 1,
      alertsSkipped: 1,
      alertsUpdated: 1,
      alertsResolved: 1,
      checked: 5,
    });
  });
});
