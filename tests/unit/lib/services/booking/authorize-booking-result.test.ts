import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieValue = vi.hoisted(() => ({ current: undefined as string | undefined }));
const accessMock = vi.hoisted(() => vi.fn());

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === 'booking_result_proof' && cookieValue.current
        ? { value: cookieValue.current }
        : undefined,
  }),
}));
vi.mock('@/lib/services/booking/booking-result-access', () => ({
  hasBookingResultAccess: accessMock,
}));

const { authorizeBookingResult } = await import('@/lib/services/booking/authorize-booking-result');

const DATA = { booking: { id: 'bk-1', organization_id: 'org-1' }, trip: 'Umrah' };

describe('authorizeBookingResult', () => {
  beforeEach(() => {
    cookieValue.current = undefined;
    accessMock.mockReset();
  });

  it('returns null for an unknown booking without checking access', async () => {
    expect(await authorizeBookingResult(null, {})).toBeNull();
    expect(accessMock).not.toHaveBeenCalled();
  });

  it('returns the data when the proof is accepted, passing query and cookie on', async () => {
    cookieValue.current = 'bk-1.sig';
    accessMock.mockResolvedValue(true);

    expect(await authorizeBookingResult(DATA, { sessionId: 'cs_1' })).toBe(DATA);
    expect(accessMock).toHaveBeenCalledWith(DATA.booking, {
      sessionId: 'cs_1',
      cookie: 'bk-1.sig',
    });
  });

  it('returns null when the proof is refused', async () => {
    accessMock.mockResolvedValue(false);
    expect(await authorizeBookingResult(DATA, {})).toBeNull();
  });
});
