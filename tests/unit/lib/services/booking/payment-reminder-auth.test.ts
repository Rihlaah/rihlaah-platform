import { beforeEach, describe, expect, it, vi } from 'vitest';

// The service transitively imports `@/lib/email` which spins up a Resend
// client at module load. Stub the key before the dynamic import.
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const ORG_A = 'org-a';
const ORG_B = 'org-b';

let callerRow: { organization_id: string; role: string[] } | null = null;
const bookingRow = {
  id: 'booking-1',
  booking_number: 'B-1',
  booking_status: 'confirmed',
  total_amount: 100,
  organization_id: ORG_A,
  trip: null,
  booking_pilgrims: [],
};

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'auth-1' } }, error: null }) },
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        single: async () =>
          table === 'users' ? { data: callerRow, error: null } : { data: bookingRow, error: null },
      };
      return chain;
    },
  }),
}));

const { sendManualPaymentReminder } =
  await import('@/lib/services/booking/payment-reminder-service');

const params = { bookingId: 'booking-1', deadline: '2026-12-01' };

beforeEach(() => {
  callerRow = null;
});

// Card #279: admin grants nothing on the platform.
describe('sendManualPaymentReminder authorization', () => {
  it.each([[['admin']], [['admin', 'organizer']]])('refuses a %j caller', async (role) => {
    callerRow = { organization_id: ORG_A, role };

    const result = await sendManualPaymentReminder(params);

    expect(result).toEqual({ success: false, message: 'Niet geautoriseerd. Log opnieuw in.' });
  });

  it('refuses an organizer of another organization', async () => {
    callerRow = { organization_id: ORG_B, role: ['organizer'] };

    const result = await sendManualPaymentReminder(params);

    expect(result).toEqual({ success: false, message: 'Je hebt geen toegang tot deze boeking.' });
  });
});
