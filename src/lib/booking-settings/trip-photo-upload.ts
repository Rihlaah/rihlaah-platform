// Card #757: the organizer picks several cover or gallery photos at once. They
// are checked together first (so a refused file leaves no orphan upload behind),
// then uploaded one by one, in order, to the photo route of the trip or the organisation.

export type TripPhotoKind = 'cover' | 'gallery';

export const TRIP_PHOTO_TYPES: readonly string[] = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];
const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * BYTES_PER_KB;
const TRIP_PHOTO_MAX_MB = 5;
/** The limit of the upload route. */
export const TRIP_PHOTO_MAX_BYTES = TRIP_PHOTO_MAX_MB * BYTES_PER_MB;

/** Whose photos these are: one trip's, or the organisation's defaults for every trip. */
export type TripPhotoOwner = { tripId: string } | { organizationId: string };

const TRIP_UPLOAD_ROUTE = '/api/upload/trip-header-image';
const ORGANIZATION_UPLOAD_ROUTE = '/api/upload/organization-header-image';

export type TripPhotoFileProblem = 'imageType' | 'imageTooLarge';

export type TripPhotoProblem =
  | { kind: TripPhotoFileProblem }
  | { kind: 'tooMany'; fit: number }
  | { kind: 'server'; message: string | null };

export interface TripPhotoUploadOutcome {
  urls: string[];
  problem: TripPhotoProblem | null;
}

interface TripPhotoUploadInput {
  owner: TripPhotoOwner;
  kind: TripPhotoKind;
  files: File[];
  /** How many more photos the list can take. */
  slots: number;
}

export function checkTripPhotoFile(file: File): TripPhotoFileProblem | null {
  if (!TRIP_PHOTO_TYPES.includes(file.type)) {
    return 'imageType';
  }
  return file.size > TRIP_PHOTO_MAX_BYTES ? 'imageTooLarge' : null;
}

function firstFileProblem(files: File[]): TripPhotoFileProblem | null {
  for (const file of files) {
    const problem = checkTripPhotoFile(file);
    if (problem) {
      return problem;
    }
  }
  return null;
}

type SingleUpload = { url: string } | { problem: TripPhotoProblem };

async function errorMessageOf(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body.error === 'string' ? body.error : null;
  } catch {
    return null;
  }
}

function uploadRouteOf(owner: TripPhotoOwner): string {
  return 'tripId' in owner ? TRIP_UPLOAD_ROUTE : ORGANIZATION_UPLOAD_ROUTE;
}

function uploadFormOf(owner: TripPhotoOwner, kind: TripPhotoKind, file: File): FormData {
  const form = new FormData();
  form.append('file', file);
  for (const [field, id] of Object.entries(owner)) {
    form.append(field, id);
  }
  form.append('kind', kind);
  return form;
}

async function uploadOnePhoto(
  owner: TripPhotoOwner,
  kind: TripPhotoKind,
  file: File,
): Promise<SingleUpload> {
  try {
    const response = await fetch(uploadRouteOf(owner), {
      method: 'POST',
      body: uploadFormOf(owner, kind, file),
    });
    if (!response.ok) {
      return { problem: { kind: 'server', message: await errorMessageOf(response) } };
    }
    const body = (await response.json()) as { url?: unknown };
    return typeof body.url === 'string' && body.url
      ? { url: body.url }
      : { problem: { kind: 'server', message: null } };
  } catch {
    return { problem: { kind: 'server', message: null } };
  }
}

async function uploadInOrder(
  owner: TripPhotoOwner,
  kind: TripPhotoKind,
  files: File[],
): Promise<TripPhotoUploadOutcome> {
  const urls: string[] = [];
  for (const file of files) {
    const stored = await uploadOnePhoto(owner, kind, file);
    if ('problem' in stored) {
      return { urls, problem: stored.problem };
    }
    urls.push(stored.url);
  }
  return { urls, problem: null };
}

/**
 * Uploads the chosen photos. A file that is not allowed stops everything before
 * the first upload; more files than places left are cut off (and reported); the
 * first refusal of the server stops the rest but keeps the photos already stored.
 */
export async function uploadTripPhotos(
  input: TripPhotoUploadInput,
): Promise<TripPhotoUploadOutcome> {
  const { owner, kind, files, slots } = input;
  const fitting = files.slice(0, Math.max(0, slots));
  const fileProblem = firstFileProblem(fitting);
  if (fileProblem) {
    return { urls: [], problem: { kind: fileProblem } };
  }
  const outcome = await uploadInOrder(owner, kind, fitting);
  const cutOff = files.length > fitting.length;
  return outcome.problem || !cutOff
    ? outcome
    : { urls: outcome.urls, problem: { kind: 'tooMany', fit: fitting.length } };
}

const CLEANUP_ROUTE = '/api/upload/trip-photo/cleanup';

/**
 * Deletes photos the organizer removed from the lists, after the settings were
 * saved. The route only deletes a photo of this trip that the saved settings no
 * longer name. A failure is logged and never thrown: the save already succeeded.
 */
export async function removeTripPhotosFromStorage(input: {
  tripId: string;
  urls: string[];
}): Promise<void> {
  if (input.urls.length === 0) {
    return;
  }
  try {
    const response = await fetch(CLEANUP_ROUTE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tripId: input.tripId, urls: input.urls }),
    });
    if (!response.ok) {
      console.error('[trip-photo-cleanup] the route refused with status', response.status);
    }
  } catch (error) {
    console.error('[trip-photo-cleanup] the request failed', error);
  }
}
