import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

// Card #683: where the documents of a registration draft live in the pilgrim-documents bucket:
// drafts/hajj/<draft_id>/<person_key>/<passport|pasfoto>_<timestamp>.<jpg|png> (contract §1 Storage).

const FILE_STEM: Record<NusukPhotoKind, string> = { passport: 'passport', pasfoto: 'pasfoto' };
const FILE_EXTENSION: Record<NusukPhotoKind, string> = { passport: 'jpg', pasfoto: 'png' };

export function hajjDraftFolder(draftId: string): string {
  return `drafts/hajj/${draftId}`;
}

export function hajjDraftDocumentPath(input: {
  draftId: string;
  personKey: number;
  kind: NusukPhotoKind;
  timestamp: number;
}): string {
  const fileName = `${FILE_STEM[input.kind]}_${input.timestamp}.${FILE_EXTENSION[input.kind]}`;
  return `${hajjDraftFolder(input.draftId)}/${input.personKey}/${fileName}`;
}

/** True only for a path this flow itself hands out, of the right kind, inside the given draft. */
export function isOwnDraftDocumentPath(
  path: string,
  draftId: string,
  kind: NusukPhotoKind,
): boolean {
  const pattern = new RegExp(`^\\d{1,2}/${FILE_STEM[kind]}_\\d{1,16}\\.${FILE_EXTENSION[kind]}$`);
  const prefix = `${hajjDraftFolder(draftId)}/`;
  return path.startsWith(prefix) && pattern.test(path.slice(prefix.length));
}
