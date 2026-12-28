import 'server-only';

import {
  NUSUK_PASFOTO_RULES,
  NUSUK_PASSPORT_RULES,
  NUSUK_TOO_HEAVY_MESSAGE,
  type NusukPhotoKind,
} from '@/lib/hajj-photo/nusuk-photo-rules';
import { validateNusukUpload } from '@/lib/hajj-photo/validate-nusuk-upload';
import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';
import { HAJJ_DOCUMENTS_BUCKET } from '@/lib/repositories/hajj-registration-repository';
import { uploadDocument } from '@/lib/repositories/secure-document-repository';

import { hajjDraftDocumentPath } from './draft-paths';

// Card #683: one Nusuk-ready photo into a registration draft. The browser already produced the
// exact format; the server checks it again (magic bytes, header dimensions, size) and stores it
// encrypted through document-upload, the single write path of pilgrim-documents.

export type DraftUploadResult =
  | { ok: true; path: string }
  | { ok: false; reason: 'invalid_file'; message: string }
  | { ok: false; reason: 'storage' };

const RULES_BY_KIND = { passport: NUSUK_PASSPORT_RULES, pasfoto: NUSUK_PASFOTO_RULES } as const;

/** Refuses an oversized upload before its bytes are read. */
export function isWithinUploadSize(kind: NusukPhotoKind, size: number): boolean {
  return size > 0 && size <= RULES_BY_KIND[kind].maxBytes;
}

async function storeEncrypted(
  path: string,
  kind: NusukPhotoKind,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<boolean> {
  const rules = RULES_BY_KIND[kind];
  // The declared type comes from the checked content, never from the browser.
  const file = new File([bytes], rules.fileName, { type: rules.mimeType });
  try {
    await uploadDocument({ bucket: HAJJ_DOCUMENTS_BUCKET, path, file });
    return true;
  } catch (error) {
    console.error('[hajj-draft-upload] encrypted upload failed', error);
    noteRouteError(error);
    return false;
  }
}

export async function uploadHajjDraftDocument(input: {
  draftId: string;
  personKey: number;
  kind: NusukPhotoKind;
  file: File;
}): Promise<DraftUploadResult> {
  if (!isWithinUploadSize(input.kind, input.file.size)) {
    return { ok: false, reason: 'invalid_file', message: NUSUK_TOO_HEAVY_MESSAGE };
  }
  const bytes = new Uint8Array(await input.file.arrayBuffer());
  const check = validateNusukUpload(input.kind, bytes);
  if (!check.ok) {
    return { ok: false, reason: 'invalid_file', message: check.message };
  }
  const path = hajjDraftDocumentPath({ ...input, timestamp: Date.now() });
  return (await storeEncrypted(path, input.kind, bytes))
    ? { ok: true, path }
    : { ok: false, reason: 'storage' };
}
