import {
  assertValidUploadFile,
  buildFileName,
  NOTE_ATTACHMENT_TYPES,
  TEN_MB,
  uploadFileToStorage,
} from '@/lib/services/upload/file-upload-service';

import type { UploadResult } from '@/lib/services/upload/file-upload-service';

const NOTE_ATTACHMENT_VALIDATION = {
  allowedTypes: NOTE_ATTACHMENT_TYPES,
  maxSizeBytes: TEN_MB,
  typeErrorMessage: 'Alleen PDF, Word documenten en afbeeldingen zijn toegestaan',
  sizeErrorMessage: 'Bestand is te groot. Maximum 10MB toegestaan',
};

export async function uploadNoteAttachment(file: File): Promise<UploadResult> {
  await assertValidUploadFile(file, NOTE_ATTACHMENT_VALIDATION);

  const fileName = buildFileName('note-attachment', file.name);

  return uploadFileToStorage(file, {
    bucketName: 'note-attachments',
    filePath: fileName,
  });
}
