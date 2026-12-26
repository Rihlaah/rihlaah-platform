import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #663: every known rpc_complete_booking_with_pilgrims error answers a
// Dutch sentence for the main booker; an unknown one answers the general
// sentence with the error code, and never the backend text.

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;
const HTTP_INTERNAL_SERVER_ERROR = 500;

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

async function answerFor(
  error: { message: string; code?: string; details?: string },
  pilgrim: { email?: string } = {},
) {
  rpc.mockImplementation(async (name: string) =>
    name === 'rpc_booking_completion_view'
      ? { data: { is_partial: false, booking_pilgrim_ids: [] }, error: null }
      : { data: null, error },
  );
  const { processCompletion } = await import('@/lib/services/booking/booking-completion-service');
  const { mapBookingErrorToResponse } = await import('@/lib/services/booking/booking-error-mapper');
  const failure = await processCompletion({
    token: 'tok',
    pilgrims: [{ booking_pilgrim_id: 'bp-1', first_name: 'Amina', last_name: 'Test', ...pilgrim }],
  } as Parameters<typeof processCompletion>[0]).catch((thrown: unknown) => thrown);
  const response = mapBookingErrorToResponse(failure, 'test');
  return { status: response.status, ...((await response.json()) as object) };
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

const COUNT_SENTENCE =
  'Het aantal pelgrims komt niet overeen met uw boeking. Ververs de pagina en probeer het opnieuw.';
const unknownSentence = (reference: string) =>
  `De gegevens konden niet worden opgeslagen. Probeer het later opnieuw of neem contact op met uw reisorganisatie en vermeld foutcode ${reference}.`;

describe('known completion RPC errors', () => {
  it.each([
    [
      'Token has already been used',
      HTTP_BAD_REQUEST,
      'VALIDATION_FAILED',
      'Deze link is verlopen of al gebruikt. Neem contact op met uw reisorganisatie.',
    ],
    [
      'Version mismatch: expected 1, got 2',
      HTTP_CONFLICT,
      'BOOKING_VERSION_CONFLICT',
      'De boeking is gewijzigd. Laad de pagina opnieuw om verder te gaan.',
    ],
    [
      'BOOKING_VERSION_CONFLICT: Version mismatch',
      HTTP_CONFLICT,
      'BOOKING_VERSION_CONFLICT',
      'De boeking is gewijzigd. Laad de pagina opnieuw om verder te gaan.',
    ],
    ['BOOKING_PILGRIM_COUNT_MISMATCH', HTTP_BAD_REQUEST, 'VALIDATION_FAILED', COUNT_SENTENCE],
    [
      'Number of provided pilgrims (1) does not match the booking records (2).',
      HTTP_BAD_REQUEST,
      'VALIDATION_FAILED',
      COUNT_SENTENCE,
    ],
    ['Booking pilgrim not found: bp-9', HTTP_BAD_REQUEST, 'VALIDATION_FAILED', COUNT_SENTENCE],
    [
      'ROOM_TYPE_BOOKED_MISMATCH',
      HTTP_BAD_REQUEST,
      'VALIDATION_FAILED',
      'Het kamertype komt niet overeen met uw boeking. Neem contact op met uw reisorganisatie.',
    ],
  ])('%s', async (message, status, code, error) => {
    expect(await answerFor({ message })).toEqual({ status, code, error });
  });
});

describe('unknown completion RPC errors', () => {
  it('names the marker the backend raised, without its detail', async () => {
    const answer = await answerFor({ message: 'SOME_NEW_CHECK: secret detail', code: 'P0001' });
    expect(answer).toEqual({
      status: HTTP_INTERNAL_SERVER_ERROR,
      code: 'INTERNAL',
      error: unknownSentence('SOME_NEW_CHECK'),
    });
  });

  it('names the SQLSTATE when there is no marker, without the backend text', async () => {
    const answer = await answerFor({ message: 'null value in column "secret"', code: '23502' });
    expect(answer).toMatchObject({
      status: HTTP_INTERNAL_SERVER_ERROR,
      error: unknownSentence('23502'),
    });
  });

  it('still names a code when the backend sent none', async () => {
    const answer = await answerFor({ message: '' });
    expect(answer).toMatchObject({ error: unknownSentence('ONBEKEND') });
  });
});

// Card #819: the visitor learns nothing about the app; the company's staff get an alert.
describe('completion for a company with a disabled app', () => {
  const databaseRefusal = {
    code: '23514',
    message: 'nobody can be added to it',
    details: 'app_disabled',
  };

  it.each([
    ['the database', async () => answerFor(databaseRefusal)],
    [
      'provision-account',
      async () => {
        const { AppDisabledError } = await import('@/lib/auth/app-disabled');
        const { provisionPilgrimLogin } =
          await import('@/lib/services/pilgrim/pilgrim-account-service');
        vi.mocked(provisionPilgrimLogin).mockRejectedValueOnce(new AppDisabledError());
        return answerFor({ message: 'not reached' }, { email: 'amina@example.test' });
      },
    ],
  ])('answers the general sentence and raises one alert for %s', async (_who, submit) => {
    const { raiseOrgAlert } = await import('@/lib/services/alerts/raise-org-alert');
    vi.mocked(raiseOrgAlert).mockClear();

    const answer = await submit();

    expect(answer).toMatchObject({ status: HTTP_INTERNAL_SERVER_ERROR });
    expect(JSON.stringify(answer)).not.toMatch(/app|uitgeschakeld/i);
    expect(raiseOrgAlert).toHaveBeenCalledOnce();
    expect(vi.mocked(raiseOrgAlert).mock.calls[0]?.[1]).toMatchObject({
      organizationId: 'org-1',
      tripId: 'trip-1',
      bookingId: 'booking-1',
      title: 'Boekingsgegevens niet opgeslagen',
      actionLink: '/dashboard/organisator/boekingen/booking-1',
    });
  });
});
