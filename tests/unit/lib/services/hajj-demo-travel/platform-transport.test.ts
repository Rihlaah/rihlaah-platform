// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createPlatformTransport } from '@/lib/services/hajj-demo-travel/platform-transport';

// Card #860: the form knows only the paths of its photos; the transport adds their draft.

const TOKEN_BYTES = 24;
const TOKEN = 'a1'.repeat(TOKEN_BYTES);
const DRAFT = { id: 'd1', token: 'b2'.repeat(TOKEN_BYTES), createdAt: Date.now() };
const SAVE = { token: TOKEN, revision: 1, fields: { first_name: 'Anass' } };
const fetchMock = vi.fn();
const sentBody = () => JSON.parse(String(fetchMock.mock.calls[0]![1].body));

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetchMock);
  window.localStorage.setItem('rihlaah-hajj-concept-demo-2027', JSON.stringify(DRAFT));
});
afterEach(() => vi.unstubAllGlobals());

describe('the potentials of the platform transport', () => {
  it('saves to the season of the page, without a draft when there is no photo', async () => {
    await createPlatformTransport('demo', '2027').savePotential!(SAVE);
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/public/hajj/demo/2027/potentials');
    expect(sentBody()).toEqual(SAVE);
  });

  it('adds the draft to a save with a photo', async () => {
    await createPlatformTransport('demo', '2027').savePotential!({ ...SAVE, photo_path: 'p.png' });
    expect(sentBody()).toMatchObject({
      photo_path: 'p.png',
      draft_id: DRAFT.id,
      draft_token: DRAFT.token,
    });
  });

  it('adds the draft to a beacon too', () => {
    createPlatformTransport('demo', '2027').beaconPotential!({ ...SAVE, passport_path: 'p.jpg' });
    expect(sentBody()).toMatchObject({ passport_path: 'p.jpg', draft_id: DRAFT.id });
  });
});
