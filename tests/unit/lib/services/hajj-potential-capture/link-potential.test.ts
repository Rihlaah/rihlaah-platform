import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { linkPotentialQuietly } from '@/lib/services/hajj-potential-capture/link-potential';
import { hashDraftToken } from '@/lib/services/hajj-registration/draft-token';

const link = vi.hoisted(() => vi.fn());
vi.mock('@/lib/repositories/hajj-potential-capture-repository', () => ({
  linkHajjPotential: link,
}));

// Card #860: a sent registration takes its potential out of the list, and never fails on it.

const TOKEN_BYTES = 24;
const TOKEN = 'a1'.repeat(TOKEN_BYTES);
const linkWith = (body: unknown) =>
  linkPotentialQuietly({ seasonId: 'season-1', body, registrationId: 'reg-1' });

beforeEach(() => {
  link.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('linkPotentialQuietly', () => {
  it('links the entry of the token', async () => {
    await linkWith({ potential_token: TOKEN });
    expect(link).toHaveBeenCalledExactlyOnceWith(
      { seasonId: 'season-1', tokenHash: hashDraftToken(TOKEN) },
      'reg-1',
    );
  });

  it('does nothing without a usable token', async () => {
    await linkWith({});
    await linkWith({ potential_token: 'nope' });
    expect(link).not.toHaveBeenCalled();
  });

  it('tries once more', async () => {
    link.mockRejectedValueOnce(new Error('down'));
    await linkWith({ potential_token: TOKEN });
    expect(link).toHaveBeenCalledTimes(2);
    expect(console.error).not.toHaveBeenCalled();
  });

  it('gives up without failing and without logging the token', async () => {
    link.mockRejectedValue(new Error('down'));
    await expect(linkWith({ potential_token: TOKEN })).resolves.toBeUndefined();
    expect(link).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(TOKEN);
  });
});
