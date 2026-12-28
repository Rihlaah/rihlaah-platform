import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { processCompletion } from '@/lib/services/booking/booking-completion-service';

// Card #652: complete-profile must run the partial-room check after the
// completion RPC, and must still succeed when that check throws.

// Set before the static import above runs, so no real Resend client is built; a dynamic import
// in each test paid the whole module graph against the 5 s timeout on a busy machine.
vi.hoisted(() => {
  process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';
});

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    rpc: async () => ({
      data: [
        { booking_id: 'booking-1', booking_number: 'BK-1', pilgrims_processed: 1, version: 2 },
      ],
      error: null,
    }),
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      for (const method of ['select', 'eq', 'in', 'limit']) {
        builder[method] = () => builder;
      }
      const row =
        table === 'booking_completion_tokens'
          ? {
              booking_id: 'booking-1',
              expires_at: '2999-01-01T00:00:00Z',
              used_at: null,
              bookings: { organization_id: 'org-1', version: 1, trip_id: 'trip-1' },
            }
          : { id: 'booking-1', trip_id: 'trip-1', trip: null, booking_pilgrims: [] };
      builder.single = async () => ({ data: row, error: null });
      builder.maybeSingle = async () => ({ data: null, error: null });
      builder.then = (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null });
      return builder;
    },
  }),
}));

vi.mock('@/lib/actions/branding', () => ({
  getOrganizationBranding: vi.fn(async () => ({ branding: { companyName: 'Test Org' } })),
}));

const raisePartialRoomAlertsMock = vi.fn();
vi.mock('@/lib/services/booking/partial-room-alert-service', () => ({
  raisePartialRoomAlertsIfNeeded: (bookingId: string) => raisePartialRoomAlertsMock(bookingId),
}));

vi.mock('@/lib/services/alerts/raise-org-alert', () => ({ raiseOrgAlert: vi.fn() }));
vi.mock('@/lib/services/pilgrim/passport-update-link-service', () => ({
  sendPassportUpdateLink: vi.fn(),
}));
vi.mock('@/lib/email/passport-expiry', () => ({ sendBrandedPassportExpiryAlert: vi.fn() }));

function complete() {
  return processCompletion({
    token: 'token-1',
    pilgrims: [{ first_name: 'Mohammed', last_name: 'Test', preferred_roomtype: '3-persoons' }],
  } as never);
}

beforeEach(() => {
  raisePartialRoomAlertsMock.mockResolvedValue(undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('processCompletion partial-room wiring', () => {
  it('runs the partial-room check for the completed booking', async () => {
    await complete();
    expect(raisePartialRoomAlertsMock).toHaveBeenCalledWith('booking-1');
  });

  it('still succeeds when the partial-room check throws', async () => {
    raisePartialRoomAlertsMock.mockRejectedValue(new Error('room_type_counts broke'));
    await expect(complete()).resolves.toMatchObject({ ok: true, booking_id: 'booking-1' });
    expect(console.error).toHaveBeenCalled();
  });
});
