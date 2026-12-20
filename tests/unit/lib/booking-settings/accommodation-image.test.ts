import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  accommodationImagePayload,
  resolveAccommodationImage,
  STANDARD_ACCOMMODATION_IMAGE_URL,
  uploadAccommodationImage,
} from '@/lib/booking-settings/accommodation-image';
import { TRIP_PHOTO_MAX_BYTES } from '@/lib/booking-settings/trip-photo-upload';

// Card #787: an accommodation shows its own image, else the organisation's
// default, else the standard image the app has always shown. Images are uploaded
// one at a time to /api/upload/accommodation-image.

function photo(type = 'image/png', size = 10): File {
  return new File([new Uint8Array(size)], 'hotel.png', { type });
}

function answerWith(answer: { ok: boolean; body: unknown }) {
  const fetchMock = vi.fn().mockResolvedValue({ ok: answer.ok, json: async () => answer.body });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('resolveAccommodationImage', () => {
  it('uses the own image first', () => {
    expect(
      resolveAccommodationImage({ ownUrl: 'https://cdn/own.jpg', defaultUrl: 'https://cdn/d.jpg' }),
    ).toEqual({ url: 'https://cdn/own.jpg', source: 'own' });
  });

  it('uses the organisation default without an own image', () => {
    expect(resolveAccommodationImage({ ownUrl: null, defaultUrl: 'https://cdn/d.jpg' })).toEqual({
      url: 'https://cdn/d.jpg',
      source: 'organization',
    });
  });

  it('uses the standard image without both', () => {
    expect(resolveAccommodationImage({ ownUrl: '  ', defaultUrl: undefined })).toEqual({
      url: STANDARD_ACCOMMODATION_IMAGE_URL,
      source: 'standard',
    });
  });
});

describe('uploadAccommodationImage', () => {
  it('posts the file with the trip id and answers the url', async () => {
    const fetchMock = answerWith({ ok: true, body: { url: 'https://cdn/1.png' } });

    const outcome = await uploadAccommodationImage({ owner: { tripId: 'trip-1' }, file: photo() });

    expect(outcome).toEqual({ url: 'https://cdn/1.png', problem: null });
    const [route, init] = fetchMock.mock.calls[0];
    expect(route).toBe('/api/upload/accommodation-image');
    const form = init.body as FormData;
    expect(form.get('tripId')).toBe('trip-1');
    expect(form.get('organizationId')).toBeNull();
  });

  it('posts the organisation id for the default image', async () => {
    const fetchMock = answerWith({ ok: true, body: { url: 'https://cdn/d.png' } });

    await uploadAccommodationImage({ owner: { organizationId: 'org-1' }, file: photo() });

    const form = fetchMock.mock.calls[0][1].body as FormData;
    expect(form.get('organizationId')).toBe('org-1');
    expect(form.get('tripId')).toBeNull();
  });

  it('refuses a wrong type or a too large file before any upload', async () => {
    const fetchMock = answerWith({ ok: true, body: { url: 'x' } });
    const owner = { tripId: 'trip-1' };

    const wrongType = await uploadAccommodationImage({ owner, file: photo('image/svg+xml') });
    const tooLarge = await uploadAccommodationImage({
      owner,
      file: photo('image/png', TRIP_PHOTO_MAX_BYTES + 1),
    });

    expect(wrongType).toEqual({ url: null, problem: { kind: 'imageType' } });
    expect(tooLarge).toEqual({ url: null, problem: { kind: 'imageTooLarge' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers the server message on a refusal', async () => {
    answerWith({ ok: false, body: { error: 'Geen toegang' } });

    const outcome = await uploadAccommodationImage({ owner: { tripId: 'trip-1' }, file: photo() });

    expect(outcome).toEqual({ url: null, problem: { kind: 'server', message: 'Geen toegang' } });
  });
});

describe('accommodationImagePayload', () => {
  it('writes the own image when the row has one', () => {
    expect(accommodationImagePayload({ image_url: 'https://cdn/own.jpg' })).toEqual({
      image_url: 'https://cdn/own.jpg',
    });
  });

  it('writes null when the image was removed, so the default returns', () => {
    expect(accommodationImagePayload({ image_url: null })).toEqual({ image_url: null });
    expect(accommodationImagePayload({ image_url: '' })).toEqual({ image_url: null });
  });

  it('leaves the image alone when the row never had the field', () => {
    expect(accommodationImagePayload({})).toEqual({});
  });
});
