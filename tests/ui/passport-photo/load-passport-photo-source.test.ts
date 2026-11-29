// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

import { loadPassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';

vi.mock('@/lib/utils/prepare-upload-file', () => ({
  tryPrepareUploadFile: async (file: File) => ({ file, error: null }),
}));

const MIB = 1024 * 1024;

describe('loadPassportPhotoSource', () => {
  it('refuses a source over 25 MB before decoding it', async () => {
    const huge = new File([new Uint8Array(26 * MIB)], 'groot.jpg', { type: 'image/jpeg' });
    await expect(loadPassportPhotoSource(huge)).resolves.toEqual({
      source: null,
      error: 'Deze foto is te groot (maximaal 25 MB). Kies een kleinere foto.',
    });
  });

  it('refuses a file type other than JPG, PNG or HEIC', async () => {
    const gif = new File(['GIF89a'], 'foto.gif', { type: 'image/gif' });
    const loaded = await loadPassportPhotoSource(gif);
    expect(loaded.error).toContain('JPG, PNG of HEIC');
  });
});
