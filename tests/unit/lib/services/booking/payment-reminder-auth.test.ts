import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ActingContextModule from '@/lib/auth/acting-context';
import type { ActingContext } from '@/lib/auth/acting-context';

// The service transitively imports `@/lib/email` which spins up a Resend
// client at module load. Stub the key before the dynamic import.
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const ORG_A = 'org-a';
const ORG_B = 'org-b';

let callerRow: { id?: string; organization_id: string; role: string[] } | null = null;
let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };

vi.mock('@/lib/auth/acting-context', async (importOriginal) => ({
  ...(await importOriginal<typeof ActingContextModule>()),
  resolveActingContext: async () => actingContext,
}));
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
        // Fully paid booking: an authorized caller stops at "no outstanding amount".
        in: async () => ({ data: [{ amount: 100, stripe_status: 'paid' }], error: null }),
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
  actingContext = { kind: 'organizer', roles: ['organizer'] };
});

describe('sendManualPaymentReminder authorization', () => {
  // Card #281: an admin without an org grant gets nothing on the platform.
  it.each([[['admin']], [['admin', 'organizer']]])('refuses a %j caller', async (role) => {
    actingContext = { kind: 'admin-no-grant' };
    callerRow = { organization_id: ORG_A, role };

    const result = await sendManualPaymentReminder(params);

    expect(result).toEqual({ success: false, message: 'Niet geautoriseerd. Log opnieuw in.' });
  });

  it('refuses an organizer of another organization', async () => {
    callerRow = { organization_id: ORG_B, role: ['organizer'] };

    const result = await sendManualPaymentReminder(params);

    expect(result).toEqual({ success: false, message: 'Je hebt geen toegang tot deze boeking.' });
  });

  it('refuses a booking outside the org an admin acts for', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: ORG_B, adminUserId: 'admin-1' };

    const result = await sendManualPaymentReminder(params);

    expect(result).toEqual({ success: false, message: 'Je hebt geen toegang tot deze boeking.' });
  });

  it('lets an admin past authorization for a booking of the granted org', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: ORG_A, adminUserId: 'admin-1' };

    const result = await sendManualPaymentReminder(params);

    expect(result).toEqual({
      success: false,
      message: 'Deze boeking heeft geen openstaand bedrag.',
    });
  });
});
