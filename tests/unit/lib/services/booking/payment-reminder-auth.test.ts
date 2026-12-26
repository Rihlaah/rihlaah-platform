import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ActingContextModule from '@/lib/auth/acting-context';
import type { ActingContext } from '@/lib/auth/acting-context';

// The service transitively imports `@/lib/email` which spins up a Resend
// client at module load. Stub the key before the dynamic import.
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const ORG_A = 'org-a';
const ORG_B = 'org-b';

let callerRow: {
  id?: string;
  organization_id: string;
  role: string[];
  login_app_id: string | null;
  status: string;
} | null = null;
let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };
// public.booking_balance as the reminder reads it (card #632); null = unreadable.
let openBalance: number | null = 0;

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
    from: () => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        single: async () => ({ data: bookingRow, error: null }),
        // Only the caller's own rows are awaited without single().
        then: (resolve: (value: unknown) => unknown) =>
          resolve({ data: callerRow ? [callerRow] : [], error: null }),
      };
      return chain;
    },
    // By default a fully paid booking: an authorized caller stops at "no outstanding amount".
    rpc: async () =>
      openBalance === null
        ? { data: null, error: { message: 'booking_balance unavailable' } }
        : {
            data: [
              {
                total_amount: 100,
                received: 100 - openBalance,
                refunded: 0,
                refund_pending: 0,
                net_paid: 100 - openBalance,
                balance: openBalance,
              },
            ],
            error: null,
          },
  }),
}));

const { sendManualPaymentReminder } =
  await import('@/lib/services/booking/payment-reminder-service');

const params = { bookingId: 'booking-1', deadline: '2026-12-01' };

beforeEach(() => {
  callerRow = null;
  openBalance = 0;
  actingContext = { kind: 'organizer', roles: ['organizer'] };
});

describe('sendManualPaymentReminder authorization', () => {
  // Card #281: an admin without an org grant gets nothing on the platform.
  it.each([[['admin']], [['admin', 'organizer']]])('refuses a %j caller', async (role) => {
    actingContext = { kind: 'admin-no-grant' };
    callerRow = { organization_id: ORG_A, role, login_app_id: null, status: 'active' };

    const result = await sendManualPaymentReminder(params);

    expect(result).toEqual({ success: false, message: 'Niet geautoriseerd. Log opnieuw in.' });
  });

  it('refuses an organizer of another organization', async () => {
    callerRow = {
      organization_id: ORG_B,
      role: ['organizer'],
      login_app_id: null,
      status: 'active',
    };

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

describe('sendManualPaymentReminder reads booking_balance (card #632)', () => {
  const NO_OPEN_AMOUNT = {
    success: false,
    message: 'Deze boeking heeft geen openstaand bedrag.',
  };

  const CREDIT_AMOUNT = 50;
  const OPEN_AMOUNT = 40;

  beforeEach(() => {
    callerRow = {
      organization_id: ORG_A,
      role: ['organizer'],
      login_app_id: null,
      status: 'active',
    };
  });

  it('sends nothing when the booking is settled', async () => {
    openBalance = 0;

    expect(await sendManualPaymentReminder(params)).toEqual(NO_OPEN_AMOUNT);
  });

  it('sends nothing when the booking is in credit (balance below zero)', async () => {
    openBalance = -CREDIT_AMOUNT;

    expect(await sendManualPaymentReminder(params)).toEqual(NO_OPEN_AMOUNT);
  });

  it('goes on to the recipient check when an amount is open', async () => {
    openBalance = OPEN_AMOUNT;

    const result = await sendManualPaymentReminder(params);

    expect(result.message).toBe('Geen e-mailadres gevonden voor de hoofdboeker');
  });

  it('refuses to guess when the balance cannot be read', async () => {
    openBalance = null;

    const result = await sendManualPaymentReminder(params);

    expect(result.success).toBe(false);
    expect(result.message).toBe('Het openstaande bedrag kon niet worden bepaald.');
  });
});
