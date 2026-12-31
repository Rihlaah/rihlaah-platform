import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  checkTripPhotoFile,
  removeTripPhotosFromStorage,
  TRIP_PHOTO_MAX_BYTES,
  uploadTripPhotos,
} from '@/lib/booking-settings/trip-photo-upload';

// Card #757: several photos are chosen at once, checked together, then
// uploaded one by one to /api/upload/trip-header-image with their kind.

function photo(name: string, type = 'image/png', size = 10): File {
  return new File([new Uint8Array(size)], name, { type });
}

function answerWith(...answers: Array<{ ok: boolean; body: unknown }>) {
  const fetchMock = vi.fn();
  for (const answer of answers) {
    fetchMock.mockResolvedValueOnce({ ok: answer.ok, json: async () => answer.body });
  }
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('checkTripPhotoFile', () => {
  it.each([['image/jpeg'], ['image/jpg'], ['image/png'], ['image/webp']])('accepts %s', (type) => {
    expect(checkTripPhotoFile(photo('a', type))).toBeNull();
  });

  it.each([['image/svg+xml'], ['application/pdf'], ['image/gif'], ['']])(
    'refuses the type %j',
    (type) => {
      expect(checkTripPhotoFile(photo('a', type))).toBe('imageType');
    },
  );

  it('refuses a file over 5 MB and accepts exactly 5 MB', () => {
    expect(checkTripPhotoFile(photo('a', 'image/png', TRIP_PHOTO_MAX_BYTES + 1))).toBe(
      'imageTooLarge',
    );
    expect(checkTripPhotoFile(photo('a', 'image/png', TRIP_PHOTO_MAX_BYTES))).toBeNull();
  });
});

describe('uploadTripPhotos', () => {
  it('uploads the files in order with the trip id and kind, and answers the urls in order', async () => {
    const fetchMock = answerWith(
      { ok: true, body: { url: 'https://cdn/1.png' } },
      { ok: true, body: { url: 'https://cdn/2.png' } },
    );

    const outcome = await uploadTripPhotos({
      owner: { tripId: 'trip-1' },
      kind: 'gallery',
      files: [photo('1.png'), photo('2.png')],
      slots: 5,
    });

    expect(outcome).toEqual({ urls: ['https://cdn/1.png', 'https://cdn/2.png'], problem: null });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/upload/trip-header-image');
    expect(init.method).toBe('POST');
    const form = init.body as FormData;
    expect(form.get('tripId')).toBe('trip-1');
    expect(form.get('kind')).toBe('gallery');
    expect((form.get('file') as File).name).toBe('1.png');
  });

  it('uploads a default photo of the organisation to its own route', async () => {
    const fetchMock = answerWith({ ok: true, body: { url: 'https://cdn/1.png' } });

    await uploadTripPhotos({
      owner: { organizationId: 'org-1' },
      kind: 'cover',
      files: [photo('1.png')],
      slots: 5,
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/upload/organization-header-image');
    const form = init.body as FormData;
    expect(form.get('organizationId')).toBe('org-1');
    expect(form.get('tripId')).toBeNull();
    expect(form.get('kind')).toBe('cover');
  });

  it('uploads nothing when one of the files is not allowed', async () => {
    const fetchMock = answerWith();

    const outcome = await uploadTripPhotos({
      owner: { tripId: 'trip-1' },
      kind: 'cover',
      files: [photo('1.png'), photo('2.svg', 'image/svg+xml')],
      slots: 5,
    });

    expect(outcome).toEqual({ urls: [], problem: { kind: 'imageType' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uploads nothing when one of the files is too large', async () => {
    const fetchMock = answerWith();

    const outcome = await uploadTripPhotos({
      owner: { tripId: 'trip-1' },
      kind: 'cover',
      files: [photo('1.png'), photo('big.png', 'image/png', TRIP_PHOTO_MAX_BYTES + 1)],
      slots: 5,
    });

    expect(outcome.problem).toEqual({ kind: 'imageTooLarge' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uploads only as many files as there are places left and says how many fit', async () => {
    const fetchMock = answerWith(
      { ok: true, body: { url: 'https://cdn/1.png' } },
      { ok: true, body: { url: 'https://cdn/2.png' } },
    );

    const outcome = await uploadTripPhotos({
      owner: { tripId: 'trip-1' },
      kind: 'cover',
      files: [photo('1.png'), photo('2.png'), photo('3.png')],
      slots: 2,
    });

    expect(outcome.urls).toEqual(['https://cdn/1.png', 'https://cdn/2.png']);
    expect(outcome.problem).toEqual({ kind: 'tooMany', fit: 2 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('uploads nothing when there is no place left', async () => {
    const fetchMock = answerWith();

    const outcome = await uploadTripPhotos({
      owner: { tripId: 'trip-1' },
      kind: 'cover',
      files: [photo('1.png')],
      slots: 0,
    });

    expect(outcome).toEqual({ urls: [], problem: { kind: 'tooMany', fit: 0 } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the photos that were stored and stops at the first refusal of the server', async () => {
    const fetchMock = answerWith(
      { ok: true, body: { url: 'https://cdn/1.png' } },
      { ok: false, body: { error: 'Bestand is leeg' } },
      { ok: true, body: { url: 'https://cdn/3.png' } },
    );

    const outcome = await uploadTripPhotos({
      owner: { tripId: 'trip-1' },
      kind: 'cover',
      files: [photo('1.png'), photo('2.png'), photo('3.png')],
      slots: 5,
    });

    expect(outcome).toEqual({
      urls: ['https://cdn/1.png'],
      problem: { kind: 'server', message: 'Bestand is leeg' },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('answers a failed request without a message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const outcome = await uploadTripPhotos({
      owner: { tripId: 'trip-1' },
      kind: 'cover',
      files: [photo('1.png')],
      slots: 5,
    });

    expect(outcome).toEqual({ urls: [], problem: { kind: 'server', message: null } });
  });

  it('answers a reply without a url as a failure', async () => {
    answerWith({ ok: true, body: { success: true } });

    const outcome = await uploadTripPhotos({
      owner: { tripId: 'trip-1' },
      kind: 'cover',
      files: [photo('1.png')],
      slots: 5,
    });

    expect(outcome).toEqual({ urls: [], problem: { kind: 'server', message: null } });
  });
});

// Card #757: after a save, the photos the organizer removed are deleted from
// storage. A failure is logged and never reaches the caller.
describe('removeTripPhotosFromStorage', () => {
  it('asks the cleanup route to delete the removed photos of the trip', async () => {
    const fetchMock = answerWith({ ok: true, body: { success: true } });

    await removeTripPhotosFromStorage({ tripId: 'trip-1', urls: ['a.jpg', 'b.jpg'] });

    expect(fetchMock).toHaveBeenCalledWith('/api/upload/trip-photo/cleanup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tripId: 'trip-1', urls: ['a.jpg', 'b.jpg'] }),
    });
  });

  it('does not call the route when nothing was removed', async () => {
    const fetchMock = answerWith();

    await removeTripPhotosFromStorage({ tripId: 'trip-1', urls: [] });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('logs a refusal of the route and does not throw', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    answerWith({ ok: false, body: { error: 'nope' } });

    await expect(
      removeTripPhotosFromStorage({ tripId: 'trip-1', urls: ['a.jpg'] }),
    ).resolves.toBeUndefined();

    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });

  it('logs a failed request and does not throw', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    await expect(
      removeTripPhotosFromStorage({ tripId: 'trip-1', urls: ['a.jpg'] }),
    ).resolves.toBeUndefined();

    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });
});
