import 'server-only';

import { HAJJ_DOCUMENTS_BUCKET } from '@/lib/repositories/hajj-registration-repository';
import { uploadDocument } from '@/lib/repositories/secure-document-repository';
import { hajjDraftFolder } from '@/lib/services/hajj-registration/draft-paths';

// Card #770: the Nusuk confirmation is what Nusuk gave the applicant: a PDF, a JPG or a PNG of at
// most 4 MiB. It is judged by its content and stored encrypted in the registration's own draft.

const BYTES_PER_KIB = 1024;
const MAX_MIB = 4;

export const NUSUK_CONFIRMATION_MAX_BYTES = MAX_MIB * BYTES_PER_KIB * BYTES_PER_KIB;

// The first bytes of each file type, one character per byte.
const SIGNATURES = [
  { extension: 'pdf', mimeType: 'application/pdf', signature: '%PDF' },
  { extension: 'jpg', mimeType: 'image/jpeg', signature: '\u00ff\u00d8\u00ff' },
  { extension: 'png', mimeType: 'image/png', signature: '\u0089PNG' },
] as const;

export type ConfirmationType = (typeof SIGNATURES)[number];

function startsWith(bytes: Uint8Array, signature: string): boolean {
  return [...signature].every((character, index) => bytes[index] === character.charCodeAt(0));
}

/** Null for any other content, also for an empty or oversized file. */
export function confirmationTypeOf(bytes: Uint8Array): ConfirmationType | null {
  if (bytes.length === 0 || bytes.length > NUSUK_CONFIRMATION_MAX_BYTES) {
    return null;
  }
  return SIGNATURES.find(({ signature }) => startsWith(bytes, signature)) ?? null;
}

export interface ConfirmationUpload {
  draftId: string;
  type: ConfirmationType;
  bytes: Uint8Array<ArrayBuffer>;
}

/** The stored path, or null when storing failed. */
export async function storeNusukConfirmation({
  draftId,
  type,
  bytes,
}: ConfirmationUpload): Promise<string | null> {
  const name = `bevestiging_${Date.now()}.${type.extension}`;
  const path = `${hajjDraftFolder(draftId)}/nusuk/${name}`;
  try {
    const file = new File([bytes], name, { type: type.mimeType });
    await uploadDocument({ bucket: HAJJ_DOCUMENTS_BUCKET, path, file });
    return path;
  } catch (error: unknown) {
    console.error('[hajj-add-document] storing the confirmation failed', error);
    return null;
  }
}
