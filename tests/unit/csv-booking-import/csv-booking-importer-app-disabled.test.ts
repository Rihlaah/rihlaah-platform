import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { importBookingGroup } from '@/lib/services/import/csv-booking-importer';

import type { BookingGroup } from '@/lib/services/import/csv-booking-grouper';

// Card #819: an app disabled during an import must not leave a booking without travellers.

const DISABLED =
  'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.';
const REFUSAL = { code: '23514', message: 'nobody can be added', details: 'app_disabled' };

const createBookingMock = vi.fn();
vi.mock('@/lib/services/booking/creation/booking-creation-orchestrator', () => ({
  createBooking: () => createBookingMock(),
}));

const provisionAccountMock = vi.fn();
vi.mock('@/lib/auth/provision-account', () => ({
  provisionAccount: () => provisionAccountMock(),
}));

const rpcMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    rpc: rpcMock,
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () => ({
            data: [{ id: 'bp-1', type: 'main', email: null, created_at: '2026-01-01' }],
            error: null,
          }),
        }),
      }),
    }),
  }),
}));

const GROUP = {
  reference: 'BK001',
  rows: [{ rowNumber: 2, row: { pilgrim_email: 'a@example.com', room_type_count_id: 'r-1' } }],
} as unknown as BookingGroup;

const SCOPE = { organizationId: 'org-1', actorAuthUserId: 'actor-1' };

const ROLLBACK = [
  'rpc_rollback_imported_booking',
  { p_booking_id: 'b-1', p_organization_id: 'org-1' },
];

function refuseRpc(refused: string): void {
  rpcMock.mockImplementation(async (name: string) => {
    if (name === refused) {
      return { data: null, error: REFUSAL };
    }
    return { data: [{ token: 'tok' }], error: null };
  });
}

beforeEach(() => {
  createBookingMock.mockResolvedValue({ id: 'b-1', bookingNumber: 'RH-1' });
  provisionAccountMock.mockResolvedValue({ authUserId: 'auth-1' });
  refuseRpc('none');
});

afterEach(() => {
  vi.resetAllMocks();
});

describe('importBookingGroup when the app gets disabled mid-import', () => {
  it('removes the booking when the login is refused', async () => {
    provisionAccountMock.mockRejectedValue({ errorCode: 'app_disabled' });

    const result = await importBookingGroup(GROUP, SCOPE);

    expect(result).toEqual({ reference: 'BK001', status: 'error', error: DISABLED });
    expect(rpcMock).toHaveBeenCalledWith(...ROLLBACK);
  });

  it.each(['rpc_finalize_imported_booking', 'rpc_complete_booking_with_pilgrims'])(
    'removes the booking when %s refuses',
    async (refused) => {
      refuseRpc(refused);

      const result = await importBookingGroup(GROUP, SCOPE);

      expect(result).toEqual({ reference: 'BK001', status: 'error', error: DISABLED });
      expect(rpcMock).toHaveBeenCalledWith(...ROLLBACK);
    },
  );
});
