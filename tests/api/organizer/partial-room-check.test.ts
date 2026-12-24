import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OrganizerAuthError } from '@/lib/services/organizer/organizer-service-errors';

import type { NextRequest } from 'next/server';

import { POST } from '@/app/api/organizer/bookings/[bookingId]/partial-room-check/route';

const BOOKING = '00000000-0000-4000-8000-000000000004';

const authenticate = vi.fn();
const check = vi.fn();
let owned: unknown = null;

vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: () => authenticate(),
}));
vi.mock('@/lib/services/booking/partial-room-alert-service', () => ({
  raisePartialRoomAlertsIfNeeded: (id: string) => check(id),
}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => {
    const builder = {
      select: () => builder,
      eq: () => builder,
      maybeSingle: async () => ({ data: owned, error: null }),
    };
    return { from: () => builder };
  },
}));

const post = (bookingId = BOOKING) =>
  POST({ headers: new Headers() } as NextRequest, { params: Promise.resolve({ bookingId }) });

beforeEach(() => {
  authenticate.mockReset().mockResolvedValue({ organizationId: 'org-1' });
  check.mockReset();
  owned = { id: BOOKING };
});

describe('POST partial-room-check (card #804)', () => {
  it('checks the rooms of an own booking', async () => {
    expect((await post()).status).toBe(200);
    expect(check).toHaveBeenCalledWith(BOOKING);
  });

  it('answers 404 for a booking of another organization', async () => {
    owned = null;

    expect((await post()).status).toBe(404);
    expect(check).not.toHaveBeenCalled();
  });

  it('answers 401 without a session', async () => {
    authenticate.mockRejectedValue(new OrganizerAuthError('Unauthorized'));

    expect((await post()).status).toBe(401);
  });

  it('refuses an invalid id', async () => {
    expect((await post('nope')).status).toBe(400);
  });
});
