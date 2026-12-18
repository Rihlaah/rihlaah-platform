import { allPhotoUrlsIn } from '@/lib/booking-settings/trip-photo-lists';
import { findSavedModalConfigOverride } from '@/lib/repositories/trip-photo-settings-repository';
import { deleteStorageFiles } from '@/lib/services/storage/storage-path-extractor';
import { TRIP_BUCKET, TRIP_PHOTO_FOLDERS } from '@/lib/services/upload/upload-trip-service';

// Card #757: a photo the organizer removed from the cover or gallery list is
// deleted from storage after the settings were saved. Only a file that is a
// cover or gallery photo of this very trip and that the saved settings no
// longer name may go; anything else is skipped.

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PUBLIC_URL_PATTERN = new RegExp(
  `^https?://[^/?#]+/storage/v1/object/public/${TRIP_BUCKET}/([^?#]+)(?:[?#].*)?$`,
);

// What follows `<tripId>_` in a file name, per folder. Cover photos are named
// `cover_<uuid>`; the older single cover is `header_<timestamp>`.
const NAME_PATTERNS = new Map<string, RegExp>([
  [
    TRIP_PHOTO_FOLDERS.cover,
    new RegExp(`^(?:cover_${UUID}\\.(?:jpg|png|webp)|header_\\d+\\.[A-Za-z0-9]+)$`),
  ],
  [TRIP_PHOTO_FOLDERS.gallery, new RegExp(`^gallery_${UUID}\\.(?:jpg|png|webp)$`)],
]);

/** The storage path of a cover or gallery photo of this trip, else `null`. */
export function tripPhotoStoragePath(url: string, tripId: string): string | null {
  const match = PUBLIC_URL_PATTERN.exec(url.trim());
  const [folder, name, ...deeper] = (match?.[1] ?? '').split('/');
  const prefix = `${tripId}_`;
  const namePattern = NAME_PATTERNS.get(folder);
  const isTripPhotoName = name?.startsWith(prefix) && namePattern?.test(name.slice(prefix.length));
  return deeper.length === 0 && isTripPhotoName ? `${folder}/${name}` : null;
}

interface CleanupResult {
  deleted: number;
  skipped: number;
}

export async function deleteRemovedTripPhotos(
  tripId: string,
  urls: string[],
): Promise<CleanupResult> {
  const distinctUrls = [...new Set(urls)];
  const candidates = [
    ...new Set(distinctUrls.flatMap((url) => tripPhotoStoragePath(url, tripId) ?? [])),
  ];
  if (candidates.length === 0) {
    return { deleted: 0, skipped: distinctUrls.length };
  }
  const stillUsed = allPhotoUrlsIn(await findSavedModalConfigOverride(tripId));
  const removable = candidates.filter((path) => !stillUsed.some((used) => used.includes(path)));
  const outcome = await deleteStorageFiles(TRIP_BUCKET, removable);
  if (outcome.failed) {
    throw new Error('Deleting the removed trip photos from storage failed');
  }
  return { deleted: removable.length, skipped: distinctUrls.length - removable.length };
}
