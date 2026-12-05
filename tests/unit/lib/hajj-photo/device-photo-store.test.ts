import { describe, expect, it, vi } from 'vitest';

import {
  clearDevicePhotos,
  devicePhotoKey,
  isDevicePhotoStorePersistent,
  loadDevicePhotos,
  removeDevicePhotos,
  saveDevicePhoto,
  subscribeToDevicePhotos,
} from '@/lib/hajj-photo/device-photo-store';

// Node has no IndexedDB, so this runs the in-memory fallback of private mode.
const SEASON = { orgSlug: 'demo', seasonSlug: '2027' };
const OTHER_SEASON = { orgSlug: 'demo', seasonSlug: '2028' };

function photo(name: string): File {
  return new File(['x'], name, { type: 'image/png' });
}

describe('device photo store', () => {
  it('keys a file by season, person and kind', () => {
    expect(devicePhotoKey(SEASON, 0, 'pasfoto')).toBe('demo/2027/0/pasfoto');
    expect(devicePhotoKey(SEASON, 2, 'passport')).toBe('demo/2027/2/passport');
  });

  it('keeps the files per person and season, and says they are not kept after a reload', async () => {
    await saveDevicePhoto(SEASON, { personIndex: 0, kind: 'pasfoto', file: photo('main.png') });
    await saveDevicePhoto(SEASON, { personIndex: 1, kind: 'passport', file: photo('one.jpg') });
    await saveDevicePhoto(OTHER_SEASON, {
      personIndex: 1,
      kind: 'pasfoto',
      file: photo('other.png'),
    });

    const photos = await loadDevicePhotos(SEASON);
    expect(photos[0]?.pasfoto?.name).toBe('main.png');
    expect(photos[1]?.passport?.name).toBe('one.jpg');
    expect(photos[1]?.pasfoto).toBeUndefined();
    expect(await isDevicePhotoStorePersistent()).toBe(false);
  });

  it('replaces, removes and clears, and tells the listeners', async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToDevicePhotos(listener);
    await saveDevicePhoto(SEASON, { personIndex: 0, kind: 'pasfoto', file: photo('new.png') });
    expect((await loadDevicePhotos(SEASON))[0]?.pasfoto?.name).toBe('new.png');

    await removeDevicePhotos(SEASON, [1]);
    expect((await loadDevicePhotos(SEASON))[1]).toBeUndefined();

    await clearDevicePhotos(SEASON);
    expect(await loadDevicePhotos(SEASON)).toEqual({});
    expect((await loadDevicePhotos(OTHER_SEASON))[1]?.pasfoto?.name).toBe('other.png');
    expect(listener).toHaveBeenCalled();
    unsubscribe();
  });
});
