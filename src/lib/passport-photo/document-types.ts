// Pilgrim document types as the organizer sees them (card #605 adds Pasfoto).
// The database normalizes document_type (cards #428 and #605): every passport
// spelling becomes `passport`, every visa spelling `visum` and every passport
// photo spelling `pasfoto`; other values are stored as written.

import {
  PASSPORT_PHOTO_DOCUMENT_LABEL,
  PASSPORT_PHOTO_DOCUMENT_TYPE,
} from './passport-photo-rules';

export const PILGRIM_DOCUMENT_TYPE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'paspoort', label: 'Paspoort' },
  { value: 'visum', label: 'Visum' },
  { value: 'certificaat', label: 'Certificaat' },
  { value: 'verzekering', label: 'Verzekering' },
  { value: 'overig', label: 'Overig' },
  { value: PASSPORT_PHOTO_DOCUMENT_TYPE, label: PASSPORT_PHOTO_DOCUMENT_LABEL },
];

const NORMALIZED_TYPES: Readonly<Record<string, string>> = {
  paspoort: 'passport',
  passport: 'passport',
  visum: 'visum',
  visa: 'visum',
  pasfoto: PASSPORT_PHOTO_DOCUMENT_TYPE,
  passport_photo: PASSPORT_PHOTO_DOCUMENT_TYPE,
  'passport photo': PASSPORT_PHOTO_DOCUMENT_TYPE,
};

const LABELS: Readonly<Record<string, string>> = {
  passport: 'Paspoort',
  visum: 'Visum',
  certificaat: 'Certificaat',
  verzekering: 'Verzekering',
  overig: 'Overig',
  [PASSPORT_PHOTO_DOCUMENT_TYPE]: PASSPORT_PHOTO_DOCUMENT_LABEL,
};

const TYPE_SLUGS: Readonly<Record<string, string>> = {
  passport: 'passport',
  visum: 'visum',
  certificaat: 'certificate',
  verzekering: 'insurance',
  overig: 'other',
  [PASSPORT_PHOTO_DOCUMENT_TYPE]: 'passportPhoto',
};

/**
 * Catalog key (namespace `pilgrims`) of the label of a known document type, or null when the type
 * is unknown (it is then shown as written). Card #703: the Dutch words are those of `LABELS`.
 */
export function documentTypeKey(documentType: string | null | undefined): string | null {
  const normalized = normalizeDocumentType(documentType)?.trim().toLowerCase();
  const slug = normalized && Object.hasOwn(TYPE_SLUGS, normalized) ? TYPE_SLUGS[normalized] : null;
  return slug ? `detail.documentTypes.${slug}` : null;
}

/** Same mapping as the database's normalize_document_type; null stays null. */
export function normalizeDocumentType(documentType: string | null | undefined): string | null {
  if (documentType === null || documentType === undefined) {
    return null;
  }
  return NORMALIZED_TYPES[documentType.trim().toLowerCase()] ?? documentType;
}

/** Dutch label for the documents list; unknown types are shown as written. */
export function documentTypeLabel(documentType: string | null | undefined): string {
  const normalized = normalizeDocumentType(documentType);
  if (!normalized) {
    return '—';
  }
  return LABELS[normalized.trim().toLowerCase()] ?? normalized;
}
