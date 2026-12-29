import { localizeUploadMessage } from '@/lib/i18n/server/upload-messages';
import { uploadDocument } from '@/lib/repositories/secure-document-repository';
import { extractStoragePath } from '@/lib/services/storage/storage-path-extractor';
import {
  headerMatchesAllowedTypes,
  SIGNATURE_HEADER_LENGTH,
} from '@/lib/services/upload/file-signature';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { SecureDocumentBucket } from '@/lib/repositories/secure-document-repository';

export const IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'] as const;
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
  /** Forwarded to document-upload, which enforces the `pasfoto` format (card #605). */
  documentType?: string | null;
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

export const EMPTY_FILE_MESSAGE = 'Het bestand is leeg';
export const INVALID_CONTENT_MESSAGE =
  'Het bestand is geen geldig PDF-, afbeeldings- of Office-bestand';

/**
 * A rejected upload: the message is safe to show and maps to HTTP 400. The
 * constants and configs below are Dutch; assertValidUploadFile throws the
 * message in the language of the request (Dutch without a language signal).
 */
export class UploadValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UploadValidationError';
  }
}

async function localizedValidationError(dutchMessage: string): Promise<UploadValidationError> {
  return new UploadValidationError(await localizeUploadMessage(dutchMessage));
}

async function readSignatureHeader(file: File): Promise<Uint8Array> {
  const header = await file.slice(0, SIGNATURE_HEADER_LENGTH).arrayBuffer();
  return new Uint8Array(header);
}

/**
 * Throws an UploadValidationError unless the file is non-empty, within the
 * size limit, of an allowed claimed type, and its leading bytes really are
 * one of the allowed formats.
 */
export async function assertValidUploadFile(
  file: File,
  config: FileValidationConfig,
): Promise<void> {
  if (file.size === 0) {
    throw await localizedValidationError(EMPTY_FILE_MESSAGE);
  }
  const claimedTypeError = validateUploadFile(file, config);
  if (claimedTypeError) {
    throw await localizedValidationError(claimedTypeError);
  }
  const header = await readSignatureHeader(file);
  if (!headerMatchesAllowedTypes(header, config.allowedTypes)) {
    throw await localizedValidationError(INVALID_CONTENT_MESSAGE);
  }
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

/**
 * Buckets whose objects are encrypted at rest (card #157). Their bytes may
 * only be written through the `document-upload` Edge Function — a direct
 * storage upload would store readable plaintext.
 */
const ENCRYPTED_DOCUMENT_BUCKETS: readonly SecureDocumentBucket[] = [
  'pilgrim-documents',
  'guide-documents',
];

function isEncryptedDocumentBucket(bucketName: string): bucketName is SecureDocumentBucket {
  return (ENCRYPTED_DOCUMENT_BUCKETS as readonly string[]).includes(bucketName);
}

async function uploadEncryptedDocument(
  file: File,
  bucket: SecureDocumentBucket,
  config: UploadConfig,
): Promise<UploadResult> {
  const uploaded = await uploadDocument({
    bucket,
    path: config.filePath,
    file,
    documentType: config.documentType,
  });
  return {
    publicUrl: uploaded.publicUrl,
    fileName: uploaded.path.split('/').pop() ?? uploaded.path,
    filePath: uploaded.path,
  };
}

export async function uploadFileToStorage(file: File, config: UploadConfig): Promise<UploadResult> {
  if (isEncryptedDocumentBucket(config.bucketName)) {
    return uploadEncryptedDocument(file, config.bucketName, config);
  }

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
