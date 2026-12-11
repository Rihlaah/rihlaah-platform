// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sendHajjEvents } from '@/lib/services/hajj-analytics/hajj-event-sender';
import { clearStoredMemoryForTests } from '@/lib/services/hajj-analytics/safe-storage';
import { getHajjVisitorIdentity } from '@/lib/services/hajj-analytics/visitor-id';

// Card #687: the request: URL, body, beacon and fetch fallback, storage failure.

const CONTEXT = { orgSlug: 'umrah-travel', seasonSlug: '2027' };
const URL_PATH = '/api/public/hajj/umrah-travel/2027/events';
const EVENTS = [{ type: 'page_view' as const }];

beforeEach(() => {
  clearStoredMemoryForTests();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('sendHajjEvents', () => {
  it('sends through the beacon as text/plain when the page goes away', async () => {
    const sendBeacon = vi.fn().mockReturnValue(true);
    vi.stubGlobal('navigator', {
      ...navigator,
      sendBeacon,
      userAgent: 'Mozilla/5.0 (iPhone) Mobile',
    });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await sendHajjEvents(CONTEXT, EVENTS, { useBeacon: true });
    expect(fetchSpy).not.toHaveBeenCalled();
    const [url, blob] = sendBeacon.mock.calls[0] as [string, Blob];
    expect(url).toBe(URL_PATH);
    expect(blob.type).toContain('text/plain');
    const body = JSON.parse(await blob.text()) as Record<string, unknown>;
    expect(body).toMatchObject({ deviceType: 'mobile', source: 'direct', events: EVENTS });
    expect(Object.keys(body).sort()).toEqual(
      ['deviceType', 'events', 'sessionId', 'source', 'visitorId'].sort(),
    );
  });

  it('falls back to fetch with keepalive when the beacon refuses', async () => {
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: vi.fn().mockReturnValue(false) });
    const fetchSpy = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchSpy);
    await sendHajjEvents(CONTEXT, EVENTS, { useBeacon: true });
    expect(fetchSpy).toHaveBeenCalledWith(
      URL_PATH,
      expect.objectContaining({ method: 'POST', keepalive: true }),
    );
  });

  it('retries once when the network fails and then gives up silently', async () => {
    const fetchSpy = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetchSpy);
    await expect(sendHajjEvents(CONTEXT, EVENTS, { useBeacon: false })).resolves.toBeUndefined();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});

describe('getHajjVisitorIdentity', () => {
  it('keeps the visitor id and the session id between calls', () => {
    const first = getHajjVisitorIdentity('umrah-travel', '2027');
    expect(getHajjVisitorIdentity('umrah-travel', '2027')).toEqual(first);
    expect(window.localStorage.getItem('hajj-analytics:umrah-travel:2027')).toBe(first.visitorId);
    expect(window.sessionStorage.getItem('hajj-analytics:umrah-travel:2027')).toBe(first.sessionId);
  });

  it('falls back to memory when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const first = getHajjVisitorIdentity('umrah-travel', '2027');
    expect(first.visitorId).toMatch(/^[0-9a-f-]{36}$/);
    expect(getHajjVisitorIdentity('umrah-travel', '2027')).toEqual(first);
  });
});
