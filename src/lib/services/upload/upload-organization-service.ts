import {
  buildFileName,
  cleanupOldFile,
  FIVE_MB,
  IMAGE_WITH_SVG_TYPES,
  uploadFileToStorage,
  validateUploadFile,
} from '@/lib/services/upload/file-upload-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { UploadResult } from '@/lib/services/upload/file-upload-service';

const ORG_IMAGE_VALIDATION = {
  allowedTypes: IMAGE_WITH_SVG_TYPES,
  maxSizeBytes: FIVE_MB,
  typeErrorMessage: 'Alleen JPEG, PNG, WebP en SVG bestanden zijn toegestaan',
  sizeErrorMessage: 'Bestand is te groot. Maximum grootte is 5MB',
};

const ORG_BUCKET = 'organization-logos';

interface OrgLogoUploadParams {
  organisationId: string;
  file: File;
}

interface OrgHeaderImageUploadParams {
  organisationId: string;
  file: File;
}

async function fetchOrgLogoUrl(organisationId: string): Promise<string | null> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data } = await supabaseAdmin
    .from('organization_booking_settings')
    .select('branding_logo_url')
    .eq('organisatie_id', organisationId)
    .maybeSingle();
  return data?.branding_logo_url ?? null;
}

async function fetchOrgHeaderImageUrl(organisationId: string): Promise<string | null> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data } = await supabaseAdmin
    .from('organization_booking_settings')
    .select('branding_header_image_url')
    .eq('organisatie_id', organisationId)
    .maybeSingle();
  return data?.branding_header_image_url ?? null;
}

async function upsertOrgBrandingField(
  organisationId: string,
  fieldName: string,
  publicUrl: string,
): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();
  const { error } = await supabaseAdmin.from('organization_booking_settings').upsert(
    {
      organisatie_id: organisationId,
      [fieldName]: publicUrl,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'organisatie_id' },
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
  const { organisationId, file } = params;

  const validationError = validateUploadFile(file, ORG_IMAGE_VALIDATION);
  if (validationError) {
    throw new Error(validationError);
  }

  const existingLogoUrl = await fetchOrgLogoUrl(organisationId);
  if (existingLogoUrl) {
    await cleanupOldFile(existingLogoUrl, ORG_BUCKET);
  }

  const fileName = buildFileName(organisationId, file.name);
  const result = await uploadFileToStorage(file, {
    bucketName: ORG_BUCKET,
    filePath: `logos/${fileName}`,
  });

  try {
    await upsertOrgBrandingField(organisationId, 'branding_logo_url', result.publicUrl);
  } catch (upsertError) {
    await cleanupStorageOnError(result.filePath);
    throw upsertError;
  }

  return result;
}

export async function uploadOrganizationHeaderImage(
  params: OrgHeaderImageUploadParams,
): Promise<UploadResult> {
  const { organisationId, file } = params;

  const validationError = validateUploadFile(file, ORG_IMAGE_VALIDATION);
  if (validationError) {
    throw new Error(validationError);
  }

  const existingHeaderUrl = await fetchOrgHeaderImageUrl(organisationId);
  if (existingHeaderUrl) {
    await cleanupOldFile(existingHeaderUrl, ORG_BUCKET);
  }

  const fileExtension = file.name.split('.').pop();
  const fileName = `${organisationId}_header_${Date.now()}.${fileExtension}`;
  const result = await uploadFileToStorage(file, {
    bucketName: ORG_BUCKET,
    filePath: `header-images/${fileName}`,
  });

  try {
    await upsertOrgBrandingField(organisationId, 'branding_header_image_url', result.publicUrl);
  } catch (upsertError) {
    await cleanupStorageOnError(result.filePath);
    throw upsertError;
  }

  return result;
}
