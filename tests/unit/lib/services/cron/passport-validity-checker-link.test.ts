import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sendPassportUpdateLinkMock = vi.fn();
vi.mock('@/lib/services/pilgrim/passport-update-link-service', () => ({
  sendPassportUpdateLink: (input: unknown) => sendPassportUpdateLinkMock(input),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: vi.fn(() => {
    throw new Error('Supabase must not be touched by this helper');
  }),
}));

const PILGRIM_ID = 'pilgrim-1';
const TRIP_ID = 'trip-1';

async function importChecker() {
  return import('@/lib/services/cron/passport-validity-checker');
}

beforeEach(() => {
  sendPassportUpdateLinkMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('trySendPassportUpdateLink', () => {
  it('asks the service to reuse an active token and counts a sent link', async () => {
    sendPassportUpdateLinkMock.mockResolvedValue({
      sent: true,
      tokenId: 'token-row-1',
      recipient: 'pilgrim@example.test',
    });
    const { trySendPassportUpdateLink } = await importChecker();

    const outcome = await trySendPassportUpdateLink(PILGRIM_ID, TRIP_ID);

    expect(sendPassportUpdateLinkMock).toHaveBeenCalledWith({
      pilgrimId: PILGRIM_ID,
      tripId: TRIP_ID,
      reuseActiveToken: true,
    });
    expect(outcome).toEqual({ linkSent: true, linkSkipped: false });
  });

  it('counts a skipped link when the service declined to send', async () => {
    sendPassportUpdateLinkMock.mockResolvedValue({ sent: false, reason: 'active_token_exists' });
    const { trySendPassportUpdateLink } = await importChecker();

    expect(await trySendPassportUpdateLink(PILGRIM_ID, TRIP_ID)).toEqual({
      linkSent: false,
      linkSkipped: true,
    });
  });

  it('logs and swallows a failure instead of breaking the cron run', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    sendPassportUpdateLinkMock.mockRejectedValue(new Error('rpc down'));
    const { trySendPassportUpdateLink } = await importChecker();

    const outcome = await trySendPassportUpdateLink(PILGRIM_ID, TRIP_ID);

    expect(outcome).toEqual({ linkSent: false, linkSkipped: true });
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
