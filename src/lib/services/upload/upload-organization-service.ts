import { randomUUID } from 'node:crypto';

import {
  assertValidUploadFile,
  buildFileName,
  cleanupOldFile,
  FIVE_MB,
  IMAGE_TYPES,
  uploadFileToStorage,
} from '@/lib/services/upload/file-upload-service';
import { IMAGE_EXTENSIONS } from '@/lib/services/upload/upload-trip-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { UploadResult } from '@/lib/services/upload/file-upload-service';
import type { TripPhotoKind } from '@/lib/services/upload/upload-trip-service';

// SVG is intentionally excluded: this bucket ('organization-logos') is public,
// and inline SVG can carry <script>/onload markup (stored XSS).
const ORG_IMAGE_VALIDATION = {
  allowedTypes: IMAGE_TYPES,
  maxSizeBytes: FIVE_MB,
  typeErrorMessage: 'Alleen JPEG, PNG en WebP bestanden zijn toegestaan',
  sizeErrorMessage: 'Bestand is te groot. Maximum grootte is 5MB',
};

const ORG_BUCKET = 'organization-logos';

interface OrgLogoUploadParams {
  organizationId: string;
  file: File;
}

interface OrgHeaderImageUploadParams {
  organizationId: string;
  file: File;
}

async function fetchOrgLogoUrl(organizationId: string): Promise<string | null> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data } = await supabaseAdmin
    .from('organization_booking_settings')
    .select('branding_logo_url')
    .eq('organization_id', organizationId)
    .maybeSingle();
  return data?.branding_logo_url ?? null;
}

async function fetchOrgIconUrl(organizationId: string): Promise<string | null> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data } = await supabaseAdmin
    .from('organization_booking_settings')
    .select('branding_icon_url')
    .eq('organization_id', organizationId)
    .maybeSingle();
  return data?.branding_icon_url ?? null;
}

async function fetchOrgHeaderImageUrl(organizationId: string): Promise<string | null> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data } = await supabaseAdmin
    .from('organization_booking_settings')
    .select('branding_header_image_url')
    .eq('organization_id', organizationId)
    .maybeSingle();
  return data?.branding_header_image_url ?? null;
}

async function upsertOrgBrandingField(
  organizationId: string,
  fieldName: string,
  publicUrl: string,
): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();
  const { error } = await supabaseAdmin.from('organization_booking_settings').upsert(
    {
      organization_id: organizationId,
      [fieldName]: publicUrl,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'organization_id' },
  );
  if (error) {
    throw new Error(error.message);
  }
}

async function cleanupStorageOnError(filePath: string): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();
  await supabaseAdmin.storage.from(ORG_BUCKET).remove([filePath]);
}

export async function uploadOrganizationLogo(params: OrgLogoUploadParams): Promise<UploadResult> {
  const { organizationId, file } = params;

  await assertValidUploadFile(file, ORG_IMAGE_VALIDATION);

  const existingLogoUrl = await fetchOrgLogoUrl(organizationId);
  if (existingLogoUrl) {
    await cleanupOldFile(existingLogoUrl, ORG_BUCKET);
  }

  const fileName = buildFileName(organizationId, file.name);
  const result = await uploadFileToStorage(file, {
    bucketName: ORG_BUCKET,
    filePath: `logos/${fileName}`,
  });

  try {
    await upsertOrgBrandingField(organizationId, 'branding_logo_url', result.publicUrl);
  } catch (upsertError) {
    await cleanupStorageOnError(result.filePath);
    throw upsertError;
  }

  return result;
}

/** The square company icon: the round sender avatar of organizer messages in the app. */
export async function uploadOrganizationIcon(params: OrgLogoUploadParams): Promise<UploadResult> {
  const { organizationId, file } = params;

  await assertValidUploadFile(file, ORG_IMAGE_VALIDATION);

  const existingIconUrl = await fetchOrgIconUrl(organizationId);
  if (existingIconUrl) {
    await cleanupOldFile(existingIconUrl, ORG_BUCKET);
  }

  const fileName = buildFileName(organizationId, file.name);
  const result = await uploadFileToStorage(file, {
    bucketName: ORG_BUCKET,
    filePath: `icons/${fileName}`,
  });

  try {
    await upsertOrgBrandingField(organizationId, 'branding_icon_url', result.publicUrl);
  } catch (upsertError) {
    await cleanupStorageOnError(result.filePath);
    throw upsertError;
  }

  return result;
}

export async function uploadOrganizationHeaderImage(
  params: OrgHeaderImageUploadParams,
): Promise<UploadResult> {
  const { organizationId, file } = params;

  await assertValidUploadFile(file, ORG_IMAGE_VALIDATION);

  const existingHeaderUrl = await fetchOrgHeaderImageUrl(organizationId);
  if (existingHeaderUrl) {
    await cleanupOldFile(existingHeaderUrl, ORG_BUCKET);
  }

  const fileExtension = file.name.split('.').pop();
  const fileName = `${organizationId}_header_${Date.now()}.${fileExtension}`;
  const result = await uploadFileToStorage(file, {
    bucketName: ORG_BUCKET,
    filePath: `header-images/${fileName}`,
  });

  try {
    await upsertOrgBrandingField(organizationId, 'branding_header_image_url', result.publicUrl);
  } catch (upsertError) {
    await cleanupStorageOnError(result.filePath);
    throw upsertError;
  }

  return result;
}

const ORGANIZATION_PHOTO_FOLDERS: Record<TripPhotoKind, string> = {
  cover: 'header-images',
  gallery: 'gallery-images',
};

interface OrgTripPhotoUploadParams {
  organizationId: string;
  kind: TripPhotoKind;
  file: File;
}

/**
 * One more default cover or gallery photo, under its own name. Nothing is saved or
 * deleted here: the list is saved with the settings, and a trip that copied the
 * defaults into its own settings may still show an older photo.
 */
export async function uploadOrganizationTripPhoto(
  params: OrgTripPhotoUploadParams,
): Promise<UploadResult> {
  const { organizationId, kind, file } = params;

  await assertValidUploadFile(file, ORG_IMAGE_VALIDATION);

  const fileName = `${organizationId}_${kind}_${randomUUID()}.${IMAGE_EXTENSIONS[file.type]}`;

  return uploadFileToStorage(file, {
    bucketName: ORG_BUCKET,
    filePath: `${ORGANIZATION_PHOTO_FOLDERS[kind]}/${fileName}`,
  });
}
