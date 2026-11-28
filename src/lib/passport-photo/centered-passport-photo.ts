// The organizer's manual Pasfoto upload (card #605): there is no crop editor
// in the documents form, so the photo is cropped to its centred square and
// encoded with the same 200 x 200 / 5-100 KB rules as on complete-profile.

import { cropRect, initialCrop } from './crop-geometry';
import { encodePassportPhoto, toPassportPhotoFile } from './encode-passport-photo';
import { loadPassportPhotoSource } from './load-passport-photo-source';
import { PASSPORT_PHOTO_DOES_NOT_FIT_MESSAGE } from './passport-photo-rules';

export type CenteredPassportPhoto = { file: File; error: null } | { file: null; error: string };

/** A 200 x 200 JPEG of the centred square of the picked photo, or a Dutch error. */
export async function centeredPassportPhoto(picked: File): Promise<CenteredPassportPhoto> {
  const loaded = await loadPassportPhotoSource(picked);
  if (!loaded.source) {
    return { file: null, error: loaded.error };
  }
  const { image, dimensions, objectUrl } = loaded.source;
  try {
    const rect = cropRect(dimensions, initialCrop(dimensions));
    const blob = await encodePassportPhoto({ source: image, rect });
    return { file: toPassportPhotoFile(blob), error: null };
  } catch {
    return { file: null, error: PASSPORT_PHOTO_DOES_NOT_FIT_MESSAGE };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
