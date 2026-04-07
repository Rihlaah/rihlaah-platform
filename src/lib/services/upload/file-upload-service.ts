import { extractStoragePath } from '@/lib/services/storage/storage-path-extractor';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

export const IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'] as const;
export const IMAGE_WITH_SVG_TYPES = [...IMAGE_TYPES, 'image/svg+xml'] as const;
export const DOCUMENT_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;
export const NOTE_ATTACHMENT_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
] as const;
// eslint-disable-next-line no-magic-numbers -- byte-size constant definition
const BYTES_PER_MB = 1024 * 1024;
// eslint-disable-next-line no-magic-numbers -- readable size threshold
export const FIVE_MB = 5 * BYTES_PER_MB;
// eslint-disable-next-line no-magic-numbers -- readable size threshold
export const TEN_MB = 10 * BYTES_PER_MB;

export interface FileValidationConfig {
  allowedTypes: readonly string[];
  maxSizeBytes: number;
  typeErrorMessage: string;
  sizeErrorMessage: string;
}

export interface UploadConfig {
  bucketName: string;
  filePath: string;
}

export interface UploadResult {
  publicUrl: string;
  fileName: string;
  filePath: string;
}

export function validateUploadFile(file: File, config: FileValidationConfig): string | null {
  if (!config.allowedTypes.includes(file.type)) {
    return config.typeErrorMessage;
  }
  if (file.size > config.maxSizeBytes) {
    return config.sizeErrorMessage;
  }
  return null;
}

export function buildFileName(prefix: string, originalName: string): string {
  const fileExtension = originalName.split('.').pop();
  return `${prefix}_${Date.now()}.${fileExtension}`;
}

export function buildDocumentFileName(
  entityId: string,
  documentName: string,
  originalName: string,
): string {
  const fileExtension = originalName.split('.').pop();
  const sanitizedName = documentName.replace(/[^a-zA-Z0-9]/g, '_');
  return `${entityId}_${Date.now()}_${sanitizedName}.${fileExtension}`;
}

async function convertToBuffer(file: File): Promise<Buffer> {
  const bytes = await file.arrayBuffer();
  return Buffer.from(bytes);
}

export async function uploadFileToStorage(file: File, config: UploadConfig): Promise<UploadResult> {
  const supabaseAdmin = getSupabaseAdmin();
  const buffer = await convertToBuffer(file);

  const { error: uploadError } = await supabaseAdmin.storage
    .from(config.bucketName)
    .upload(config.filePath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data: urlData } = supabaseAdmin.storage
    .from(config.bucketName)
    .getPublicUrl(config.filePath);

  const fileName = config.filePath.split('/').pop() ?? config.filePath;

  return {
    publicUrl: urlData.publicUrl,
    fileName,
    filePath: config.filePath,
  };
}

export async function cleanupOldFile(oldUrl: string, bucketName: string): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();
  const oldFilePath = extractStoragePath(oldUrl, bucketName);

  if (!oldFilePath) {
    return;
  }

  await supabaseAdmin.storage.from(bucketName).remove([oldFilePath]);
}
