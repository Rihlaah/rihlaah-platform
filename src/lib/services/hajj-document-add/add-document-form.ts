import { z } from 'zod';

import { ADDABLE_DOCUMENT_KINDS } from './add-document-kinds';

import type { AddDocumentForm } from './add-document-types';

// Card #683: the multipart body of "Document toevoegen": `kind` and `file`, nothing else. The file
// name and type the browser sends are never used (the stored name is made on the server).

const formSchema = z.object({
  kind: z.enum(ADDABLE_DOCUMENT_KINDS),
  file: z.instanceof(File),
});

export function parseAddDocumentForm(formData: FormData | null): AddDocumentForm | null {
  if (!formData) {
    return null;
  }
  const parsed = formSchema.safeParse({ kind: formData.get('kind'), file: formData.get('file') });
  return parsed.success ? parsed.data : null;
}
