// Card #757: a trip keeps several cover photos and gallery photos in its modal
// config (trip_booking_settings.modal_config_override). Pure helpers, shared by
// the organizer dashboard and the site API.
//
// - header_image_urls: ordered cover photos, the first is the main cover.
// - header_image_url: the old single cover. It always equals the first entry
//   of header_image_urls (and is removed when the list is empty), so everything
//   that reads the single field keeps working.
// - gallery_image_urls: ordered gallery photos.

export const MAX_COVER_PHOTOS = 16;
export const MAX_GALLERY_PHOTOS = 24;

type ConfigRecord = Record<string, unknown>;

function asConfigRecord(config: unknown): ConfigRecord {
  return typeof config === 'object' && config !== null && !Array.isArray(config)
    ? (config as ConfigRecord)
    : {};
}

function usableUrls(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((entry): entry is string => typeof entry === 'string')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/** The cover photos in order; a trip with only the old single field counts as a list of one. */
export function readCoverImageUrls(config: unknown): string[] {
  const record = asConfigRecord(config);
  const list = usableUrls(record.header_image_urls);
  return list.length > 0 ? list : usableUrls([record.header_image_url]);
}

/** The gallery photos in order. */
export function readGalleryImageUrls(config: unknown): string[] {
  return usableUrls(asConfigRecord(config).gallery_image_urls);
}

/** A copy of the config holding these cover photos; the old single field follows the first one. */
export function withCoverImageUrls(config: unknown, urls: string[]): ConfigRecord {
  const { header_image_url: _previousCover, ...rest } = asConfigRecord(config);
  const [firstCover] = urls;
  return {
    ...rest,
    header_image_urls: [...urls],
    ...(firstCover ? { header_image_url: firstCover } : {}),
  };
}

/** A copy of the config holding these gallery photos. */
export function withGalleryImageUrls(config: unknown, urls: string[]): ConfigRecord {
  return { ...asConfigRecord(config), gallery_image_urls: [...urls] };
}

export function slotsLeft(current: string[], max: number): number {
  return Math.max(0, max - current.length);
}

/** The list with the new urls at the end, cut off at the limit. */
export function addImageUrls(current: string[], added: string[], max: number): string[] {
  return [...current, ...added.slice(0, slotsLeft(current, max))];
}

export function removeImageUrlAt(urls: string[], index: number): string[] {
  return urls.filter((_url, position) => position !== index);
}

/** The list with one entry moved a place back (-1) or forward (1); unchanged at the ends. */
export function moveImageUrl(urls: string[], index: number, direction: -1 | 1): string[] {
  const target = index + direction;
  if (index < 0 || index >= urls.length || target < 0 || target >= urls.length) {
    return urls;
  }
  const moved = [...urls];
  [moved[index], moved[target]] = [moved[target], moved[index]];
  return moved;
}

/**
 * Every photo address the config still names: the old single cover, the cover
 * list and the gallery list. Used to decide whether a stored file may go.
 */
export function allPhotoUrlsIn(config: unknown): string[] {
  const record = asConfigRecord(config);
  return [
    ...usableUrls([record.header_image_url]),
    ...usableUrls(record.header_image_urls),
    ...usableUrls(record.gallery_image_urls),
  ];
}

/**
 * Applies a change of the dialog config to the edit state. When no dialog config
 * is being edited (the edit was cancelled, or another section is open), the edit
 * state is returned as it is: a slow upload must not put photos in another save.
 */
export function withUpdatedModalConfig<T extends { modal_config_override?: unknown }>(
  editData: T,
  update: (config: unknown) => unknown,
): T {
  if (editData.modal_config_override === undefined) {
    return editData;
  }
  return { ...editData, modal_config_override: update(editData.modal_config_override) };
}
