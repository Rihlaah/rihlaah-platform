import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  HTTP_CONFLICT,
  VERSION_CONFLICT_MESSAGE,
} from './booking-completion-partial-token.fixtures';

// Card #647 (test plan A2 + E3): a partial token completes only its own persons,
// and a changed booking answers 409 BOOKING_VERSION_CONFLICT.

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const rpc = vi.fn();
const NEW_PERSON = 'bp-ilyas';
const FORM_VERSION = 5;
const DB_VERSION = 7;

const TOKEN_ROW = {
  booking_id: 'booking-1',
  expires_at: '2999-01-01T00:00:00Z',
  used_at: null,
  bookings: { organization_id: 'org-1', version: DB_VERSION, trip_id: 'trip-1' },
};

function chain(result: { data: unknown; error: unknown }) {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'in', 'not', 'limit']) {
    builder[method] = () => builder;
  }
  builder.single = async () => result;
  builder.maybeSingle = async () => result;
  return builder;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) =>
      table === 'booking_completion_tokens'
        ? chain({ data: TOKEN_ROW, error: null })
        : chain({ data: null, error: null }),
    rpc,
  }),
}));
vi.mock('@/lib/actions/branding', () => ({
  getOrganizationBranding: vi.fn(async () => ({ branding: {} })),
}));
vi.mock('@/lib/services/alerts/raise-org-alert', () => ({ raiseOrgAlert: vi.fn() }));
vi.mock('@/lib/services/pilgrim/passport-update-link-service', () => ({
  sendPassportUpdateLink: vi.fn(),
}));
vi.mock('@/lib/email/passport-expiry', () => ({ sendBrandedPassportExpiryAlert: vi.fn() }));
vi.mock('@/lib/services/pilgrim/pilgrim-account-service', () => ({
  checkUserIsActive: vi.fn(),
  ensurePublicUser: vi.fn(),
  provisionPilgrimLogin: vi.fn(),
  findPilgrimUserRecord: vi.fn(),
  sendActivationEmail: vi.fn(),
  updatePilgrimStatus: vi.fn(),
}));

function person(id: string) {
  return { booking_pilgrim_id: id, first_name: 'Ilyas', last_name: 'Test' };
}

function answerView(view: Record<string, unknown>, completion: Record<string, unknown>) {
  rpc.mockImplementation(async (name: string) =>
    name === 'rpc_booking_completion_view' ? { data: view, error: null } : completion,
  );
}

const PARTIAL_VIEW = {
  booking_id: 'booking-1',
  is_partial: true,
  booking_pilgrim_ids: [NEW_PERSON],
};
const COMPLETED = {
  data: [{ booking_id: 'booking-1', booking_number: 'B-1', pilgrims_processed: 1, version: 8 }],
  error: null,
};

async function complete(pilgrims: unknown[], expectedVersion?: number) {
  const { processCompletion } = await import('@/lib/services/booking/booking-completion-service');
  return processCompletion({
    token: 'tok',
    pilgrims,
    expectedVersion,
  } as Parameters<typeof processCompletion>[0]);
}

async function failureOf(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  throw new Error('unexpectedly succeeded');
}

describe('processCompletion with a partial token', () => {
  beforeEach(() => rpc.mockReset());

  it('A2: sends only the token person to the completion RPC', async () => {
    answerView(PARTIAL_VIEW, COMPLETED);

    await complete([person(NEW_PERSON)]);

    const call = rpc.mock.calls.find(([name]) => name === 'rpc_complete_booking_with_pilgrims');
    const sent = call?.[1].p_pilgrims_data as Array<{ booking_pilgrim_id: string }>;
    expect(sent.map((entry) => entry.booking_pilgrim_id)).toEqual([NEW_PERSON]);
  });

  it('refuses a submission that contains a person outside the token', async () => {
    answerView(PARTIAL_VIEW, COMPLETED);

    await expect(complete([person(NEW_PERSON), person('bp-yassin')])).rejects.toThrow();
    expect(rpc.mock.calls.map(([name]) => name)).not.toContain(
      'rpc_complete_booking_with_pilgrims',
    );
  });

  it('counts against the token persons, not against the whole booking', async () => {
    answerView({ ...PARTIAL_VIEW, booking_pilgrim_ids: [NEW_PERSON, 'bp-second'] }, COMPLETED);

    await expect(complete([person(NEW_PERSON)])).rejects.toThrow();
    expect(rpc.mock.calls.map(([name]) => name)).not.toContain(
      'rpc_complete_booking_with_pilgrims',
    );
  });

  it('sends the version the form was loaded with', async () => {
    answerView(PARTIAL_VIEW, COMPLETED);

    await complete([person(NEW_PERSON)], FORM_VERSION);

    const call = rpc.mock.calls.find(([name]) => name === 'rpc_complete_booking_with_pilgrims');
    expect(call?.[1].p_expected_version).toBe(FORM_VERSION);
  });

  it('reads the version at submit when the form sent none (older client)', async () => {
    answerView(PARTIAL_VIEW, COMPLETED);

    await complete([person(NEW_PERSON)]);

    const call = rpc.mock.calls.find(([name]) => name === 'rpc_complete_booking_with_pilgrims');
    expect(call?.[1].p_expected_version).toBe(DB_VERSION);
  });
});

describe('processCompletion without the view RPC (older backend)', () => {
  beforeEach(() => rpc.mockReset());

  it('behaves as before: no scope check', async () => {
    rpc.mockImplementation(async (name: string) =>
      name === 'rpc_booking_completion_view'
        ? { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }
        : COMPLETED,
    );

    await expect(complete([person('a'), person('b')])).resolves.toMatchObject({ ok: true });
  });
});

describe.each([
  ['BOOKING_VERSION_CONFLICT: Version mismatch: expected 5, got 8'],
  ['Version mismatch: expected 5, got 8'],
])('E3: version conflict from the backend (%s)', (message) => {
  beforeEach(() => rpc.mockReset());

  it('answers 409 BOOKING_VERSION_CONFLICT with the Dutch message', async () => {
    answerView(PARTIAL_VIEW, { data: null, error: { message } });
    const { mapBookingErrorToResponse } =
      await import('@/lib/services/booking/booking-error-mapper');

    const error = await failureOf(() => complete([person(NEW_PERSON)], FORM_VERSION));
    const response = mapBookingErrorToResponse(error, 'test');

    expect(response.status).toBe(HTTP_CONFLICT);
    await expect(response.json()).resolves.toEqual({
      code: 'BOOKING_VERSION_CONFLICT',
      error: VERSION_CONFLICT_MESSAGE,
    });
  });
});
