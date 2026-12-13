// Shared by the upload forms and the upload routes: a document without a type
// cannot be protected correctly (document-view password-protects by type).
export const DOCUMENT_TYPE_REQUIRED_MESSAGE = 'Kies een documenttype';

export function isDocumentTypeMissing(documentType: string | null | undefined): boolean {
  return !documentType || documentType.trim() === '';
}
