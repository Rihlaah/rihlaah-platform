import 'server-only';

import { decodedBase64Size } from '@/lib/utils/attachment-magic-bytes';

import type { SiteMessageRequest } from '@/lib/validations/sites-v1.schema';

// Card #757: the CV of a vacancy form travels on the same Resend mail. It is decoded in memory only:
// never stored, and never logged (a failure may log the type and the size).

type SiteMessageAttachment = NonNullable<SiteMessageRequest['attachments']>[number];

const LAST_CONTROL_CODE = 0x1f;
const DELETE_CODE = 0x7f;
const PATH_SEPARATORS = new Set(['/', '\\']);

const isPlainCharacter = (character: string): boolean => {
  const code = character.charCodeAt(0);
  return code > LAST_CONTROL_CODE && code !== DELETE_CODE && !PATH_SEPARATORS.has(character);
};

/** The file name without control characters or path separators (the schema checks it too). */
export function cleanAttachmentFilename(filename: string): string {
  return Array.from(filename)
    .map((character) => (isPlainCharacter(character) ? character : ' '))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resendAttachmentsOf(attachments: SiteMessageAttachment[] | undefined) {
  return attachments?.map((file) => ({
    filename: cleanAttachmentFilename(file.filename),
    content: Buffer.from(file.content_base64, 'base64'),
    contentType: file.content_type,
  }));
}

/** The cleaned file name for the mail body, when there is a file. */
export function attachmentNameOf(
  attachments: SiteMessageAttachment[] | undefined,
): string | undefined {
  const [file] = attachments ?? [];
  return file && cleanAttachmentFilename(file.filename);
}

/** What a failure log may say about the file: its type and size, never its name or content. */
export function attachmentLogSummary(attachments: SiteMessageAttachment[] | undefined): string {
  const [file] = attachments ?? [];
  return file
    ? `attachment ${file.content_type} ${decodedBase64Size(file.content_base64)} bytes`
    : 'no attachment';
}
