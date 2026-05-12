import {
  buildDocumentFileName,
  buildFileName,
  cleanupOldFile,
  DOCUMENT_TYPES,
  FIVE_MB,
  IMAGE_TYPES,
  TEN_MB,
  uploadFileToStorage,
  validateUploadFile,
} from '@/lib/services/upload/file-upload-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { UploadResult } from '@/lib/services/upload/file-upload-service';

const GUIDE_PHOTO_VALIDATION = {
  allowedTypes: IMAGE_TYPES,
  maxSizeBytes: FIVE_MB,
  typeErrorMessage: 'Alleen JPEG, PNG en WebP bestanden zijn toegestaan',
  sizeErrorMessage: 'Bestand is te groot. Maximum grootte is 5MB',
};

const GUIDE_DOCUMENT_VALIDATION = {
  allowedTypes: DOCUMENT_TYPES,
  maxSizeBytes: TEN_MB,
  typeErrorMessage: 'Alleen PDF, afbeeldingen, Word en Excel bestanden zijn toegestaan',
  sizeErrorMessage: 'Bestand is te groot. Maximum grootte is 10MB',
};

interface GuideDocumentInsertParams {
  guideId: string;
  documentName: string;
  documentType: string | null;
  file: File;
}

interface GuideDocumentOverwriteParams {
  documentId: string;
  file: File;
}

interface GuidePhotoUploadParams {
  guideId: string;
  file: File;
}

async function fetchGuidePhotoUrl(guideId: string): Promise<string | null> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data: guide } = await supabaseAdmin
    .from('guides')
    .select('profile_photo_url')
    .eq('id', guideId)
    .single();
  return guide?.profile_photo_url ?? null;
}

async function updateGuidePhotoUrl(guideId: string, publicUrl: string): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();
  const { error } = await supabaseAdmin
    .from('guides')
    .update({ profile_photo_url: publicUrl })
    .eq('id', guideId);
  if (error) {
    throw new Error(error.message);
  }
}

async function cleanupStorageOnError(bucketName: string, filePath: string): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();
  await supabaseAdmin.storage.from(bucketName).remove([filePath]);
}

export async function uploadGuidePhoto(params: GuidePhotoUploadParams): Promise<UploadResult> {
  const { guideId, file } = params;

  const validationError = validateUploadFile(file, GUIDE_PHOTO_VALIDATION);
  if (validationError) {
    throw new Error(validationError);
  }

  const existingPhotoUrl = await fetchGuidePhotoUrl(guideId);
  if (existingPhotoUrl) {
    await cleanupOldFile(existingPhotoUrl, 'guide-photos');
  }

  const fileName = buildFileName(guideId, file.name);
  const result = await uploadFileToStorage(file, {
    bucketName: 'guide-photos',
    filePath: `profile-photos/${fileName}`,
  });

  try {
    await updateGuidePhotoUrl(guideId, result.publicUrl);
  } catch (updateError) {
    await cleanupStorageOnError('guide-photos', result.filePath);
    throw updateError;
  }

  return result;
}

interface InsertGuideDocumentParams {
  guideId: string;
  documentName: string;
  documentType: string | null;
  publicUrl: string;
}

async function insertGuideDocumentRecord(params: InsertGuideDocumentParams) {
  const { guideId, documentName, documentType, publicUrl } = params;
  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin
    .from('guide_documents')
    .insert({
      guide_id: guideId,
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

  return data;
}

export async function uploadGuideDocument(
  params: GuideDocumentInsertParams,
): Promise<{ result: UploadResult; document: unknown }> {
  const { guideId, documentName, documentType, file } = params;

  const validationError = validateUploadFile(file, GUIDE_DOCUMENT_VALIDATION);
  if (validationError) {
    throw new Error(validationError);
  }

  const fileName = buildDocumentFileName(guideId, documentName, file.name);
  const result = await uploadFileToStorage(file, {
    bucketName: 'guide-documents',
    filePath: `guide-documents/${fileName}`,
  });

  try {
    const document = await insertGuideDocumentRecord({
      guideId,
      documentName,
      documentType,
      publicUrl: result.publicUrl,
    });
    return { result, document };
  } catch (insertError) {
    await cleanupStorageOnError('guide-documents', result.filePath);
    throw insertError;
  }
}

async function fetchGuideDocumentById(documentId: string) {
  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin
    .from('guide_documents')
    .select('id, guide_id, document_name, document_url')
    .eq('id', documentId);

  if (error) {
    throw new Error(error.message);
  }

  if (!data || data.length === 0) {
    throw new Error('Document niet gevonden');
  }

  return data[0];
}

async function updateGuideDocumentUrl(documentId: string, publicUrl: string) {
  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin
    .from('guide_documents')
    .update({
      document_url: publicUrl,
      upload_date: new Date().toISOString(),
      updated_at: new Date().toISOString(),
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

export async function overwriteGuideDocument(
  params: GuideDocumentOverwriteParams,
): Promise<{ result: UploadResult; document: unknown }> {
  const { documentId, file } = params;

  const validationError = validateUploadFile(file, GUIDE_DOCUMENT_VALIDATION);
  if (validationError) {
    throw new Error(validationError);
  }

  const existingDocument = await fetchGuideDocumentById(documentId);
  const fileName = buildDocumentFileName(
    existingDocument.guide_id,
    existingDocument.document_name,
    file.name,
  );

  const result = await uploadFileToStorage(file, {
    bucketName: 'guide-documents',
    filePath: `guide-documents/${fileName}`,
  });

  try {
    const document = await updateGuideDocumentUrl(documentId, result.publicUrl);
    return { result, document };
  } catch (updateError) {
    await cleanupStorageOnError('guide-documents', result.filePath);
    throw updateError;
  }
}
