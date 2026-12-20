import {
  checkTripPhotoFile,
  type TripPhotoProblem,
} from '@/lib/booking-settings/trip-photo-upload';

// Card #787: accommodation (hotel) images. An accommodation shows its own image,
// else the organisation's default from the booking settings, else the standard
// image the app has always shown (the same file as the app's bundled picture).
// Upload rules are the trip cover photo's: JPEG, PNG or WebP, at most 5 MB.

export const STANDARD_ACCOMMODATION_IMAGE_URL = '/images/accommodation-default.jpg';

const UPLOAD_ROUTE = '/api/upload/accommodation-image';

export type AccommodationImageSource = 'own' | 'organization' | 'standard';

export interface ResolvedAccommodationImage {
  url: string;
  source: AccommodationImageSource;
}

/** Whose image it is: one accommodation of a trip, or the organisation's default. */
export type AccommodationImageOwner = { tripId: string } | { organizationId: string };

export interface AccommodationImageUploadOutcome {
  url: string | null;
  problem: TripPhotoProblem | null;
}

function filled(url: string | null | undefined): string | null {
  const trimmed = url?.trim();
  return trimmed ? trimmed : null;
}

export function resolveAccommodationImage(images: {
  ownUrl: string | null | undefined;
  defaultUrl: string | null | undefined;
}): ResolvedAccommodationImage {
  const own = filled(images.ownUrl);
  if (own) {
    return { url: own, source: 'own' };
  }
  const organizationDefault = filled(images.defaultUrl);
  return organizationDefault
    ? { url: organizationDefault, source: 'organization' }
    : { url: STANDARD_ACCOMMODATION_IMAGE_URL, source: 'standard' };
}

function formFor(owner: AccommodationImageOwner, file: File): FormData {
  const form = new FormData();
  form.append('file', file);
  if ('tripId' in owner) {
    form.append('tripId', owner.tripId);
  } else {
    form.append('organizationId', owner.organizationId);
  }
  return form;
}

async function errorMessageOf(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body.error === 'string' ? body.error : null;
  } catch {
    return null;
  }
}

async function urlOf(response: Response): Promise<AccommodationImageUploadOutcome> {
  if (!response.ok) {
    return { url: null, problem: { kind: 'server', message: await errorMessageOf(response) } };
  }
  const body = (await response.json()) as { url?: unknown };
  return typeof body.url === 'string' && body.url
    ? { url: body.url, problem: null }
    : { url: null, problem: { kind: 'server', message: null } };
}

/** Checks the file, then uploads it; the URL is saved when the organizer saves. */
export async function uploadAccommodationImage(input: {
  owner: AccommodationImageOwner;
  file: File;
}): Promise<AccommodationImageUploadOutcome> {
  const fileProblem = checkTripPhotoFile(input.file);
  if (fileProblem) {
    return { url: null, problem: { kind: fileProblem } };
  }
  try {
    return await urlOf(
      await fetch(UPLOAD_ROUTE, { method: 'POST', body: formFor(input.owner, input.file) }),
    );
  } catch {
    return { url: null, problem: { kind: 'server', message: null } };
  }
}

/**
 * The `image_url` to save for an accommodation row of the trip form: its own
 * image, or null when it was removed (the default returns). A row without the
 * field leaves the stored image alone.
 */
export function accommodationImagePayload(row: { image_url?: string | null }): {
  image_url?: string | null;
} {
  return 'image_url' in row && row.image_url !== undefined
    ? { image_url: filled(row.image_url) }
    : {};
}
