import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { HajjDocumentKind } from '@/lib/repositories/secure-document-repository';

// Card #683/#770: the documents an organiser may add or replace, in the words of the dashboard API
// (as document-view names them), of the Nusuk rules and of the persons table.

export type PersonDocumentKind = Exclude<HajjDocumentKind, 'nusuk_confirmation'>;

export type PersonDocumentColumn = 'photo_path' | 'passport_path';

export const ADDABLE_DOCUMENT_KINDS = [
  'photo',
  'passport',
  'nusuk_confirmation',
] as const satisfies HajjDocumentKind[];

const NUSUK_KIND: Record<PersonDocumentKind, NusukPhotoKind> = {
  photo: 'pasfoto',
  passport: 'passport',
};

const COLUMN: Record<PersonDocumentKind, PersonDocumentColumn> = {
  photo: 'photo_path',
  passport: 'passport_path',
};

export function nusukKindOf(kind: PersonDocumentKind): NusukPhotoKind {
  return NUSUK_KIND[kind];
}

export function documentColumnOf(kind: PersonDocumentKind): PersonDocumentColumn {
  return COLUMN[kind];
}
