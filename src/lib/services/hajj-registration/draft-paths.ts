import { HAJJ_MAIN_BOOKER_PERSON_KEY } from '@/lib/validations/hajj-registration.schema';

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

/**
 * True only for a path this flow itself hands out: of the right kind, in the main booker's folder of
 * the given draft (the public flow takes no documents of anyone else).
 */
export function isOwnDraftDocumentPath(
  path: string,
  draftId: string,
  kind: NusukPhotoKind,
): boolean {
  const pattern = new RegExp(
    `^${HAJJ_MAIN_BOOKER_PERSON_KEY}/${FILE_STEM[kind]}_\\d{1,16}\\.${FILE_EXTENSION[kind]}$`,
  );
  const prefix = `${hajjDraftFolder(draftId)}/`;
  return path.startsWith(prefix) && pattern.test(path.slice(prefix.length));
}
