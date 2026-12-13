import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { HajjDocumentKind } from '@/lib/repositories/secure-document-repository';

// Card #683: the two documents an organiser may add, in the words of the dashboard API (`photo`,
// `passport`, as document-view names them), of the Nusuk rules and of the persons table.

export type MainBookerDocumentColumn = 'photo_path' | 'passport_path';

export const ADDABLE_DOCUMENT_KINDS = ['photo', 'passport'] as const satisfies HajjDocumentKind[];

const NUSUK_KIND: Record<HajjDocumentKind, NusukPhotoKind> = {
  photo: 'pasfoto',
  passport: 'passport',
};

const COLUMN: Record<HajjDocumentKind, MainBookerDocumentColumn> = {
  photo: 'photo_path',
  passport: 'passport_path',
};

export function nusukKindOf(kind: HajjDocumentKind): NusukPhotoKind {
  return NUSUK_KIND[kind];
}

export function documentColumnOf(kind: HajjDocumentKind): MainBookerDocumentColumn {
  return COLUMN[kind];
}
