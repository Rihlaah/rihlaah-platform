import { normalizeDocumentType } from '@/lib/passport-photo/document-types';
import { isPassportPhotoType } from '@/lib/passport-photo/passport-photo-rules';
import { validatePassportPhotoFile } from '@/lib/passport-photo/validate-passport-photo';
import {
  assertValidUploadFile,
  buildDocumentFileName,
  buildFileName,
  cleanupOldFile,
  DOCUMENT_TYPES,
  FIVE_MB,
  IMAGE_TYPES,
  TEN_MB,
  uploadFileToStorage,
  UploadValidationError,
} from '@/lib/services/upload/file-upload-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { UploadResult } from '@/lib/services/upload/file-upload-service';

const PILGRIM_PHOTO_VALIDATION = {
  allowedTypes: IMAGE_TYPES,
  maxSizeBytes: FIVE_MB,
  typeErrorMessage: 'Alleen JPEG, PNG en WebP bestanden zijn toegestaan',
  sizeErrorMessage: 'Bestand is te groot. Maximum grootte is 5MB',
};

const PILGRIM_DOCUMENT_VALIDATION = {
  allowedTypes: DOCUMENT_TYPES,
  maxSizeBytes: TEN_MB,
  typeErrorMessage: 'Alleen PDF, afbeeldingen, Word en Excel bestanden zijn toegestaan',
  sizeErrorMessage: 'Bestand is te groot. Maximum grootte is 10MB',
};

interface PilgrimPhotoUploadParams {
  pilgrimId: string;
  file: File;
  skipCleanup?: boolean;
}

interface PilgrimDocumentInsertParams {
  pilgrimId: string;
  documentName: string;
  documentType: string | null;
  file: File;
}

interface PilgrimDocumentOverwriteParams {
  documentId: string;
  file: File;
}

/** Card #605: a Pasfoto must be the 200 x 200 JPEG of 5-100 KB, also when an organizer uploads it. */
async function assertValidDocumentForType(file: File, documentType: string | null): Promise<void> {
  await assertValidUploadFile(file, PILGRIM_DOCUMENT_VALIDATION);
  if (!isPassportPhotoType(normalizeDocumentType(documentType))) {
    return;
  }
  const rejection = await validatePassportPhotoFile(file);
  if (rejection) {
    throw new UploadValidationError(rejection);
  }
}

async function fetchPilgrimPhotoUrl(pilgrimId: string): Promise<string | null> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data: pilgrim } = await supabaseAdmin
    .from('pilgrims')
    .select('profile_photo_url')
    .eq('id', pilgrimId)
    .single();
  return pilgrim?.profile_photo_url ?? null;
}

async function updatePilgrimPhotoUrl(pilgrimId: string, publicUrl: string): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();
  const { error } = await supabaseAdmin
    .from('pilgrims')
    .update({ profile_photo_url: publicUrl })
    .eq('id', pilgrimId);
  if (error) {
    throw new Error(error.message);
  }
}

async function cleanupStorageOnError(bucketName: string, filePath: string): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();
  await supabaseAdmin.storage.from(bucketName).remove([filePath]);
}

export async function uploadPilgrimPhoto(params: PilgrimPhotoUploadParams): Promise<UploadResult> {
  const { pilgrimId, file, skipCleanup } = params;

  await assertValidUploadFile(file, PILGRIM_PHOTO_VALIDATION);

  if (!skipCleanup) {
    const existingPhotoUrl = await fetchPilgrimPhotoUrl(pilgrimId);
    if (existingPhotoUrl) {
      await cleanupOldFile(existingPhotoUrl, 'pilgrim-photos');
    }
  }

  const fileName = buildFileName(pilgrimId, file.name);
  const result = await uploadFileToStorage(file, {
    bucketName: 'pilgrim-photos',
    filePath: `profile-photos/${fileName}`,
  });

  try {
    await updatePilgrimPhotoUrl(pilgrimId, result.publicUrl);
  } catch (updateError) {
    await cleanupStorageOnError('pilgrim-photos', result.filePath);
    throw updateError;
  }

  return result;
}

interface InsertPilgrimDocumentParams {
  pilgrimId: string;
  documentName: string;
  documentType: string | null;
  publicUrl: string;
}

async function insertPilgrimDocumentRecord(params: InsertPilgrimDocumentParams) {
  const { pilgrimId, documentName, documentType, publicUrl } = params;
  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin
    .from('pilgrim_documents')
    .insert({
      pilgrim_id: pilgrimId,
      document_name: documentName,
      document_url: publicUrl,
      document_type: documentType,
      upload_date: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error('Failed to persist pilgrim document record');
  }

  return data;
}

export async function uploadPilgrimDocument(
  params: PilgrimDocumentInsertParams,
): Promise<{ result: UploadResult; document: unknown }> {
  const { pilgrimId, documentName, documentType, file } = params;

  await assertValidDocumentForType(file, documentType);

  const fileName = buildDocumentFileName(pilgrimId, documentName, file.name);
  const result = await uploadFileToStorage(file, {
    bucketName: 'pilgrim-documents',
    filePath: `pilgrim-documents/${fileName}`,
    documentType: normalizeDocumentType(documentType),
  });

  try {
    const document = await insertPilgrimDocumentRecord({
      pilgrimId,
      documentName,
      documentType,
      publicUrl: result.publicUrl,
    });
    return { result, document };
  } catch (insertError) {
    await cleanupStorageOnError('pilgrim-documents', result.filePath);
    throw insertError;
  }
}

async function fetchPilgrimDocumentById(documentId: string) {
  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin
    .from('pilgrim_documents')
    .select('id, pilgrim_id, document_name, document_url, document_type')
    .eq('id', documentId);

  if (error) {
    throw new Error(error.message);
  }

  if (!data || data.length === 0) {
    throw new Error('Document niet gevonden');
  }

  return data[0];
}

async function updatePilgrimDocumentUrl(documentId: string, publicUrl: string) {
  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin
    .from('pilgrim_documents')
    .update({
      document_url: publicUrl,
      upload_date: new Date().toISOString(),
    })
    .eq('id', documentId)
    .select();

  if (error) {
    throw new Error(error.message);
  }

  if (!data || data.length === 0) {
    throw new Error('Document niet gevonden voor update');
  }

  return data[0];
}

export async function overwritePilgrimDocument(
  params: PilgrimDocumentOverwriteParams,
): Promise<{ result: UploadResult; document: unknown }> {
  const { documentId, file } = params;

  const existingDocument = await fetchPilgrimDocumentById(documentId);
  await assertValidDocumentForType(file, existingDocument.document_type);
  const fileName = buildDocumentFileName(
    existingDocument.pilgrim_id,
    existingDocument.document_name,
    file.name,
  );

  const result = await uploadFileToStorage(file, {
    bucketName: 'pilgrim-documents',
    filePath: `pilgrim-documents/${fileName}`,
    documentType: normalizeDocumentType(existingDocument.document_type),
  });

  try {
    const document = await updatePilgrimDocumentUrl(documentId, result.publicUrl);
    return { result, document };
  } catch (updateError) {
    await cleanupStorageOnError('pilgrim-documents', result.filePath);
    throw updateError;
  }
}
