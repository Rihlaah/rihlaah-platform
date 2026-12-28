import { dutchText } from '@/lib/i18n/dutch-text';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { Translate } from '@/lib/i18n/translate';

// --- Custom error classes ---

export class GuideNotFoundError extends Error {
  constructor(guideId: string) {
    super(`Guide not found: ${guideId}`);
    this.name = 'GuideNotFoundError';
  }
}

export class GuideDeleteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GuideDeleteError';
  }
}

export class GuideIsLeadGuideError extends Error {
  /** Names of the trips the guide leads; null for a trip without a name. */
  readonly tripNames: (string | null)[];

  constructor(tripNames: (string | null)[]) {
    super(`Guide is lead guide of: ${tripNames.map((name) => name ?? '?').join(', ')}`);
    this.name = 'GuideIsLeadGuideError';
    this.tripNames = tripNames;
  }

  /** The refusal text for the organiser: Dutch unless a translator (namespace trips.guides.serverMessages) is given. */
  publicMessageIn(translate: Translate): string {
    const trips = this.tripNames.map((name) => name ?? translate('unnamedTrip')).join(', ');
    return translate('leadGuideOf', { trips });
  }

  get publicMessage(): string {
    return this.publicMessageIn(dutchText('trips.guides.serverMessages'));
  }
}

// --- Types ---

interface GuideRecord {
  id: string;
  auth_user_id: string | null;
  organization_id: string | null;
  profile_photo_url: string | null;
}

interface UserRecord {
  id: string;
  email: string;
  auth_user_id: string;
  role: string[];
  organization_id: string | null;
}

// --- Storage helpers ---

function extractFilePathFromUrl(url: string, bucketName: string): string | null {
  if (!url) {
    return null;
  }
  const patterns = [`/public/${bucketName}/`, `${bucketName}/`];

  for (const pattern of patterns) {
    const index = url.indexOf(pattern);
    if (index !== -1) {
      return stripQueryString(url.substring(index + pattern.length));
    }
  }

  return stripQueryString(url);
}

function stripQueryString(path: string): string {
  const queryIndex = path.indexOf('?');
  return queryIndex !== -1 ? path.substring(0, queryIndex) : path;
}

// --- Fetch operations ---

async function fetchGuideById(guideId: string): Promise<GuideRecord> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('guides')
    .select('id, auth_user_id, organization_id, profile_photo_url')
    .eq('id', guideId)
    .single();

  if (error || !data) {
    throw new GuideNotFoundError(guideId);
  }
  return data as GuideRecord;
}

async function fetchGuideDocumentUrls(guideId: string): Promise<string[]> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('guide_documents')
    .select('document_url')
    .eq('guide_id', guideId);

  if (!data) {
    return [];
  }
  return data
    .map((doc: { document_url: string | null }) => doc.document_url)
    .filter((url): url is string => url !== null);
}

// --- Storage cleanup ---

function collectStoragePathsForGuide(params: {
  profilePhotoUrl: string | null;
  documentUrls: string[];
}): string[] {
  const paths: string[] = [];

  if (params.profilePhotoUrl) {
    const photoPath = extractFilePathFromUrl(params.profilePhotoUrl, 'guide-photos');
    if (photoPath) {
      paths.push(photoPath);
    }
  }

  for (const url of params.documentUrls) {
    const docPath = extractFilePathFromUrl(url, 'guide-documents');
    if (docPath) {
      paths.push(docPath);
    }
  }

  return paths;
}

async function deleteGuidePhotosFromStorage(paths: string[]): Promise<void> {
  const photoPaths = paths.filter((path) => path.startsWith('profile-photos/'));
  if (photoPaths.length === 0) {
    return;
  }
  await getSupabaseAdmin().storage.from('guide-photos').remove(photoPaths);
}

async function deleteGuideDocumentsFromStorage(paths: string[]): Promise<void> {
  const docPaths = paths.filter((path) => path.startsWith('guide-documents/'));
  if (docPaths.length === 0) {
    return;
  }
  await getSupabaseAdmin().storage.from('guide-documents').remove(docPaths);
}

async function cleanupGuideStorage(guide: GuideRecord): Promise<void> {
  if (!guide.auth_user_id) {
    return;
  }

  const documentUrls = await fetchGuideDocumentUrls(guide.id);
  const paths = collectStoragePathsForGuide({
    profilePhotoUrl: guide.profile_photo_url,
    documentUrls,
  });

  await deleteGuidePhotosFromStorage(paths);
  await deleteGuideDocumentsFromStorage(paths);
}

// --- User role management ---

async function fetchUserByGuide(guide: GuideRecord): Promise<UserRecord | null> {
  if (!guide.auth_user_id) {
    return null;
  }
  const { data } = await getSupabaseAdmin()
    .from('users')
    .select('id, email, auth_user_id, role, organization_id')
    .eq('auth_user_id', guide.auth_user_id)
    .eq('organization_id', guide.organization_id)
    .maybeSingle();

  return data as UserRecord | null;
}

async function removeGuideRoleFromUser(user: UserRecord): Promise<void> {
  const roles = Array.isArray(user.role) ? user.role : [user.role];
  const hasMultipleRoles = roles.length > 1;

  if (hasMultipleRoles) {
    await updateUserRolesWithoutGuide(user.id, roles);
  } else {
    await deleteUserRecord(user.id);
  }
}

async function updateUserRolesWithoutGuide(userId: string, currentRoles: string[]): Promise<void> {
  const updatedRoles = currentRoles.filter((role) => role !== 'guide');
  const { error } = await getSupabaseAdmin()
    .from('users')
    .update({ role: updatedRoles, updated_at: new Date().toISOString() })
    .eq('id', userId);

  if (error) {
    throw new GuideDeleteError('Failed to update user roles');
  }
}

async function deleteUserRecord(userId: string): Promise<void> {
  const { error } = await getSupabaseAdmin().from('users').delete().eq('id', userId);

  if (error) {
    throw new GuideDeleteError('Failed to delete user record');
  }
}

async function fetchLeadGuideTripNames(guideId: string): Promise<(string | null)[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select('trip_name')
    .eq('lead_guide_id', guideId);

  if (error) {
    throw new GuideDeleteError('Failed to check lead guide trips');
  }
  return (data ?? []).map((trip: { trip_name: string | null }) => trip.trip_name);
}

async function assertGuideIsNotLeadGuide(guideId: string): Promise<void> {
  const tripNames = await fetchLeadGuideTripNames(guideId);
  if (tripNames.length > 0) {
    throw new GuideIsLeadGuideError(tripNames);
  }
}

// --- Main service function ---

export async function deleteGuide(guideId: string): Promise<void> {
  const guide = await fetchGuideById(guideId);
  await assertGuideIsNotLeadGuide(guideId);

  try {
    await cleanupGuideStorage(guide);
  } catch {
    // Storage cleanup is best-effort; continue with deletion
  }

  const { error } = await getSupabaseAdmin().from('guides').delete().eq('id', guideId);

  if (error) {
    throw new GuideDeleteError('Failed to delete guide record');
  }

  const user = await fetchUserByGuide(guide);
  if (user) {
    try {
      await removeGuideRoleFromUser(user);
    } catch {
      // User cleanup is best-effort; guide is already deleted
    }
  }
}
