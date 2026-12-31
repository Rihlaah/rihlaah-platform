import { readCoverImageUrls, withCoverImageUrls } from './trip-photo-lists';

// The organisation's default cover photos, video and gallery for its trips. They live in
// organization_booking_settings.modal_config under the same keys as a trip's own override.
//
// The older single `branding_header_image_url` stays the first cover photo: the booking pages,
// the Hajj pages and the app still read it. An organisation that never saved a list has only
// that image, which counts here as a list of one.

export interface OrganizationDialogSettings {
  modal_config?: object | null;
  branding_header_image_url?: string | null;
}

/** The dialog config to show in the settings, with the old header image as its cover photo. */
export function organizationDialogConfig(
  settings: OrganizationDialogSettings | null | undefined,
): Record<string, unknown> {
  const config = { ...settings?.modal_config };
  const headerImageUrl = settings?.branding_header_image_url;
  return readCoverImageUrls(config).length === 0 && headerImageUrl
    ? withCoverImageUrls(config, [headerImageUrl])
    : config;
}

function sameUrls(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((url, index) => url === right[index]);
}

/**
 * Applies a change of the cover photos, video or gallery to the settings being edited. The
 * header image follows the first cover photo. While the cover photos stay the same, the old
 * header image is not turned into a list: a list replaces the standard photos of some booking
 * pages, so that only happens when the organizer changes the cover photos.
 */
export function withUpdatedOrganizationDialog<T extends OrganizationDialogSettings>(
  settings: T,
  update: (config: unknown) => unknown,
): T {
  const shown = organizationDialogConfig(settings);
  const updated = update(shown) as Record<string, unknown>;
  const covers = readCoverImageUrls(updated);
  if (!sameUrls(covers, readCoverImageUrls(shown))) {
    return { ...settings, modal_config: updated, branding_header_image_url: covers[0] ?? null };
  }
  return { ...settings, modal_config: withStoredCovers(updated, settings.modal_config) };
}

const COVER_KEYS = ['header_image_urls', 'header_image_url'] as const;

/** The updated config with the cover photo keys exactly as they are stored. */
function withStoredCovers(
  updated: Record<string, unknown>,
  stored: object | null | undefined,
): Record<string, unknown> {
  const storedConfig: Record<string, unknown> = { ...stored };
  const result = { ...updated };
  for (const key of COVER_KEYS) {
    delete result[key];
    if (key in storedConfig) {
      result[key] = storedConfig[key];
    }
  }
  return result;
}
