import { describe, expect, it, vi } from 'vitest';

// Card #605: the backend refuses a completion while a pilgrim has no passport
// photo (`PASSPORT_PHOTO_MISSING: <booking pilgrim ids>`); the platform maps
// it to a stable code with a Dutch message and the ids of those pilgrims.

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const HTTP_BAD_REQUEST = 400;

const TOKEN_ROW = {
  booking_id: 'booking-1',
  expires_at: '2999-01-01T00:00:00Z',
  used_at: null,
  bookings: { organization_id: 'org-1', version: 3, trip_id: 'trip-1' },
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
    rpc: async (name: string) =>
      name === 'rpc_booking_completion_view'
        ? { data: { booking_id: 'b1', is_partial: false, booking_pilgrim_ids: [] }, error: null }
        : { data: null, error: { message: 'PASSPORT_PHOTO_MISSING: bp-child,bp-baby' } },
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

async function completeWithoutPhotos(): Promise<unknown> {
  const { processCompletion } = await import('@/lib/services/booking/booking-completion-service');
  try {
    await processCompletion({
      token: 'tok',
      pilgrims: [{ booking_pilgrim_id: 'bp-child', first_name: 'Youssef', last_name: 'Kind' }],
    } as Parameters<typeof processCompletion>[0]);
  } catch (error) {
    return error;
  }
  throw new Error('completion unexpectedly succeeded');
}

describe('processCompletion without passport photos', () => {
  it('raises PASSPORT_PHOTO_MISSING with the booking pilgrim ids', async () => {
    const error = (await completeWithoutPhotos()) as { code: string; extra: unknown };
    expect(error.code).toBe('PASSPORT_PHOTO_MISSING');
    expect(error.extra).toEqual({ booking_pilgrim_ids: ['bp-child', 'bp-baby'] });
  });

  it('answers 400 with a Dutch message and the ids', async () => {
    const { mapBookingErrorToResponse } =
      await import('@/lib/services/booking/booking-error-mapper');
    const response = mapBookingErrorToResponse(await completeWithoutPhotos(), 'test');
    expect(response.status).toBe(HTTP_BAD_REQUEST);
    await expect(response.json()).resolves.toEqual({
      code: 'PASSPORT_PHOTO_MISSING',
      error: 'Upload een pasfoto voor iedere pelgrim voordat u de gegevens opslaat.',
      booking_pilgrim_ids: ['bp-child', 'bp-baby'],
    });
  });
});
