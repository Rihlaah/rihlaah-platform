import { randomUUID } from 'node:crypto';

import { extractStoragePath } from '@/lib/services/storage/storage-path-extractor';
import {
  assertValidUploadFile,
  cleanupOldFile,
  FIVE_MB,
  IMAGE_TYPES,
  uploadFileToStorage,
} from '@/lib/services/upload/file-upload-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { UploadResult } from '@/lib/services/upload/file-upload-service';

// SVG is intentionally excluded: this bucket ('organization-logos') is public,
// and inline SVG can carry <script>/onload markup (stored XSS).
export const TRIP_IMAGE_VALIDATION = {
  allowedTypes: IMAGE_TYPES,
  maxSizeBytes: FIVE_MB,
  typeErrorMessage: 'Alleen JPEG, PNG en WebP bestanden zijn toegestaan',
  sizeErrorMessage: 'Bestand is te groot. Maximum grootte is 5MB',
};

export const TRIP_BUCKET = 'organization-logos';

interface RoomTypeConfigEntry {
  name?: string;
  room_type?: string;
  image_url?: string;
  [key: string]: unknown;
}

interface ExtraConfigEntry {
  name?: string;
  image_url?: string;
  [key: string]: unknown;
}

interface TripHeaderImageUploadParams {
  tripId: string;
  file: File;
}

interface RoomTypeImageUploadParams {
  organizationId: string;
  roomTypeName: string;
  tripId: string | null;
  file: File;
}

interface ExtraImageUploadParams {
  organizationId: string;
  extraName: string;
  tripId: string | null;
  file: File;
}

async function fetchTripModalConfig(tripId: string): Promise<Record<string, unknown> | null> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data } = await supabaseAdmin
    .from('trip_booking_settings')
    .select('modal_config_override')
    .eq('trip_id', tripId)
    .maybeSingle();
  return (data?.modal_config_override as Record<string, unknown>) ?? null;
}

async function cleanupTripHeaderOldImage(tripId: string): Promise<void> {
  const modalConfig = await fetchTripModalConfig(tripId);
  const headerImageUrl = modalConfig?.header_image_url as string | undefined;
  if (!headerImageUrl) {
    return;
  }
  await cleanupOldFile(headerImageUrl, TRIP_BUCKET);
}

export async function uploadTripHeaderImage(
  params: TripHeaderImageUploadParams,
): Promise<UploadResult> {
  const { tripId, file } = params;

  await assertValidUploadFile(file, TRIP_IMAGE_VALIDATION);

  await cleanupTripHeaderOldImage(tripId);

  const fileExtension = file.name.split('.').pop();
  const fileName = `${tripId}_header_${Date.now()}.${fileExtension}`;

  return uploadFileToStorage(file, {
    bucketName: TRIP_BUCKET,
    filePath: `trip-header-images/${fileName}`,
  });
}

// Card #757: a trip keeps several cover photos and gallery photos. Each one is
// stored under its own name and nothing is deleted here: the photo list is only
// saved when the organizer saves the section, and the save may still be cancelled.
export type TripPhotoKind = 'cover' | 'gallery';

export const TRIP_PHOTO_FOLDERS: Record<TripPhotoKind, string> = {
  cover: 'trip-header-images',
  gallery: 'trip-gallery-images',
};

// The extension follows the validated type, never the client's file name.
export const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function isTripPhotoKind(value: unknown): value is TripPhotoKind {
  return typeof value === 'string' && Object.hasOwn(TRIP_PHOTO_FOLDERS, value);
}

interface TripPhotoUploadParams {
  tripId: string;
  kind: TripPhotoKind;
  file: File;
}

export async function uploadTripPhoto(params: TripPhotoUploadParams): Promise<UploadResult> {
  const { tripId, kind, file } = params;

  await assertValidUploadFile(file, TRIP_IMAGE_VALIDATION);

  const fileName = `${tripId}_${kind}_${randomUUID()}.${IMAGE_EXTENSIONS[file.type]}`;

  return uploadFileToStorage(file, {
    bucketName: TRIP_BUCKET,
    filePath: `${TRIP_PHOTO_FOLDERS[kind]}/${fileName}`,
  });
}

async function fetchTripRoomTypeConfig(tripId: string): Promise<RoomTypeConfigEntry[]> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data } = await supabaseAdmin
    .from('trip_booking_settings')
    .select('roomtypes_config_override')
    .eq('trip_id', tripId)
    .maybeSingle();
  const config = data?.roomtypes_config_override;
  return Array.isArray(config) ? (config as RoomTypeConfigEntry[]) : [];
}

async function fetchOrgRoomTypeConfig(organizationId: string): Promise<RoomTypeConfigEntry[]> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data } = await supabaseAdmin
    .from('organization_booking_settings')
    .select('roomtypes_config')
    .eq('organization_id', organizationId)
    .maybeSingle();
  const config = data?.roomtypes_config;
  return Array.isArray(config) ? (config as RoomTypeConfigEntry[]) : [];
}

function findRoomTypeImageUrl(
  config: RoomTypeConfigEntry[],
  roomTypeName: string,
): string | undefined {
  const entry = config.find(
    (item) => item.name === roomTypeName || item.room_type === roomTypeName,
  );
  return entry?.image_url;
}

async function cleanupOldRoomTypeImage(
  params: Pick<RoomTypeImageUploadParams, 'tripId' | 'organizationId' | 'roomTypeName'>,
): Promise<void> {
  const { tripId, organizationId, roomTypeName } = params;

  if (tripId) {
    const config = await fetchTripRoomTypeConfig(tripId);
    const oldUrl = findRoomTypeImageUrl(config, roomTypeName);
    if (oldUrl) {
      const oldPath = extractStoragePath(oldUrl, TRIP_BUCKET);
      if (oldPath) {
        const supabaseAdmin = getSupabaseAdmin();
        await supabaseAdmin.storage.from(TRIP_BUCKET).remove([oldPath]);
      }
    }
    return;
  }

  const config = await fetchOrgRoomTypeConfig(organizationId);
  const oldUrl = findRoomTypeImageUrl(config, roomTypeName);
  if (oldUrl) {
    const oldPath = extractStoragePath(oldUrl, TRIP_BUCKET);
    if (oldPath) {
      const supabaseAdmin = getSupabaseAdmin();
      await supabaseAdmin.storage.from(TRIP_BUCKET).remove([oldPath]);
    }
  }
}

export async function uploadRoomTypeImage(
  params: RoomTypeImageUploadParams,
): Promise<UploadResult> {
  const { organizationId, roomTypeName, tripId, file } = params;

  await assertValidUploadFile(file, TRIP_IMAGE_VALIDATION);

  await cleanupOldRoomTypeImage({ tripId, organizationId, roomTypeName });

  const fileExtension = file.name.split('.').pop();
  const sanitizedRoomTypeName = roomTypeName.replace(/[^a-zA-Z0-9]/g, '_');
  const prefix = tripId
    ? `trip_${tripId}_${sanitizedRoomTypeName}`
    : `org_${organizationId}_${sanitizedRoomTypeName}`;
  const fileName = `${prefix}_${Date.now()}.${fileExtension}`;

  return uploadFileToStorage(file, {
    bucketName: TRIP_BUCKET,
    filePath: `room-type-images/${fileName}`,
  });
}

async function fetchTripExtrasConfig(tripId: string): Promise<ExtraConfigEntry[]> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data } = await supabaseAdmin
    .from('trip_booking_settings')
    .select('extras_config_override')
    .eq('trip_id', tripId)
    .maybeSingle();
  const config = data?.extras_config_override;
  return Array.isArray(config) ? (config as ExtraConfigEntry[]) : [];
}

async function fetchOrgExtrasConfig(organizationId: string): Promise<ExtraConfigEntry[]> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data } = await supabaseAdmin
    .from('organization_booking_settings')
    .select('extras_config')
    .eq('organization_id', organizationId)
    .maybeSingle();
  const config = data?.extras_config;
  return Array.isArray(config) ? (config as ExtraConfigEntry[]) : [];
}

function findExtraImageUrl(config: ExtraConfigEntry[], extraName: string): string | undefined {
  return config.find((item) => item.name === extraName)?.image_url;
}

async function cleanupOldExtraImage(
  params: Pick<ExtraImageUploadParams, 'tripId' | 'organizationId' | 'extraName'>,
): Promise<void> {
  const { tripId, organizationId, extraName } = params;

  if (tripId) {
    const config = await fetchTripExtrasConfig(tripId);
    const oldUrl = findExtraImageUrl(config, extraName);
    if (oldUrl) {
      const oldPath = extractStoragePath(oldUrl, TRIP_BUCKET);
      if (oldPath) {
        const supabaseAdmin = getSupabaseAdmin();
        await supabaseAdmin.storage.from(TRIP_BUCKET).remove([oldPath]);
      }
    }
    return;
  }

  const config = await fetchOrgExtrasConfig(organizationId);
  const oldUrl = findExtraImageUrl(config, extraName);
  if (oldUrl) {
    const oldPath = extractStoragePath(oldUrl, TRIP_BUCKET);
    if (oldPath) {
      const supabaseAdmin = getSupabaseAdmin();
      await supabaseAdmin.storage.from(TRIP_BUCKET).remove([oldPath]);
    }
  }
}

async function updateTripExtraImageUrl(
  tripId: string,
  extraName: string,
  publicUrl: string,
): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();
  const config = await fetchTripExtrasConfig(tripId);
  const updatedConfig = config.map((entry) =>
    entry.name === extraName ? { ...entry, image_url: publicUrl } : entry,
  );

  await supabaseAdmin
    .from('trip_booking_settings')
    .update({ extras_config_override: updatedConfig, updated_at: new Date().toISOString() })
    .eq('trip_id', tripId);
}

async function updateOrgExtraImageUrl(
  organizationId: string,
  extraName: string,
  publicUrl: string,
): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();
  const config = await fetchOrgExtrasConfig(organizationId);
  const updatedConfig = config.map((entry) =>
    entry.name === extraName ? { ...entry, image_url: publicUrl } : entry,
  );

  await supabaseAdmin
    .from('organization_booking_settings')
    .update({ extras_config: updatedConfig, updated_at: new Date().toISOString() })
    .eq('organization_id', organizationId);
}

export async function uploadExtraImage(params: ExtraImageUploadParams): Promise<UploadResult> {
  const { organizationId, extraName, tripId, file } = params;

  await assertValidUploadFile(file, TRIP_IMAGE_VALIDATION);

  await cleanupOldExtraImage({ tripId, organizationId, extraName });

  const fileExtension = file.name.split('.').pop();
  const sanitizedExtraName = extraName.replace(/[^a-zA-Z0-9]/g, '_');
  const prefix = tripId
    ? `trip_${tripId}_extra_${sanitizedExtraName}`
    : `org_${organizationId}_extra_${sanitizedExtraName}`;
  const fileName = `${prefix}_${Date.now()}.${fileExtension}`;

  const result = await uploadFileToStorage(file, {
    bucketName: TRIP_BUCKET,
    filePath: `extra-images/${fileName}`,
  });

  if (tripId) {
    await updateTripExtraImageUrl(tripId, extraName, result.publicUrl);
  } else {
    await updateOrgExtraImageUrl(organizationId, extraName, result.publicUrl);
  }

  return result;
}
