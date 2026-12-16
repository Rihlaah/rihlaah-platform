import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #735 (same harness as card #663): every known rpc_complete_booking_with_pilgrims error answers a
// Dutch sentence for the main booker; an unknown one answers the general
// sentence with the error code, and never the backend text.

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const HTTP_BAD_REQUEST = 400;

const TOKEN_ROW = {
  booking_id: 'booking-1',
  expires_at: '2999-01-01T00:00:00Z',
  used_at: null,
  bookings: { organization_id: 'org-1', version: 3, trip_id: 'trip-1' },
};

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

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
vi.mock('@/lib/actions/branding', () => ({ getOrganizationBranding: vi.fn() }));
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

async function answerFor(error: { message: string; code?: string }) {
  rpc.mockImplementation(async (name: string) =>
    name === 'rpc_booking_completion_view'
      ? { data: { is_partial: false, booking_pilgrim_ids: [] }, error: null }
      : { data: null, error },
  );
  const { processCompletion } = await import('@/lib/services/booking/booking-completion-service');
  const { mapBookingErrorToResponse } = await import('@/lib/services/booking/booking-error-mapper');
  const failure = await processCompletion({
    token: 'tok',
    pilgrims: [{ booking_pilgrim_id: 'bp-1', first_name: 'Amina', last_name: 'Test' }],
  } as Parameters<typeof processCompletion>[0]).catch((thrown: unknown) => thrown);
  const response = mapBookingErrorToResponse(failure, 'test');
  return { status: response.status, ...((await response.json()) as object) };
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

// Card #735: the spoken-language refusals of the completion RPC.
describe('spoken-language refusals of rpc_complete_booking_with_pilgrims', () => {
  it('REQUIRED names the person and answers a Dutch sentence', async () => {
    expect(await answerFor({ message: 'SPOKEN_LANGUAGE_REQUIRED: bp-1', code: 'P0001' })).toEqual({
      status: HTTP_BAD_REQUEST,
      code: 'SPOKEN_LANGUAGE_REQUIRED',
      error: 'Kies minstens één taal voor iedere reiziger.',
      booking_pilgrim_ids: ['bp-1'],
    });
  });

  it('INVALID names the person', async () => {
    expect(await answerFor({ message: 'SPOKEN_LANGUAGE_INVALID: bp-1', code: 'P0001' })).toEqual({
      status: HTTP_BAD_REQUEST,
      code: 'SPOKEN_LANGUAGE_INVALID',
      error: 'De gekozen talen zijn ongeldig. Kies de talen opnieuw.',
      booking_pilgrim_ids: ['bp-1'],
    });
  });

  it('NOT_OFFERED names the language code', async () => {
    expect(await answerFor({ message: 'SPOKEN_LANGUAGE_NOT_OFFERED: ku', code: 'P0001' })).toEqual({
      status: HTTP_BAD_REQUEST,
      code: 'SPOKEN_LANGUAGE_NOT_OFFERED',
      error: 'Een gekozen taal wordt niet aangeboden voor deze reis. Kies een andere taal.',
      language: 'ku',
    });
  });
});
