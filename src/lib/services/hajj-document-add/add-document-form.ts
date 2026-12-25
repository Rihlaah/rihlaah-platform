import { z } from 'zod';

import { ADDABLE_DOCUMENT_KINDS } from './add-document-kinds';

import type { AddDocumentForm } from './add-document-types';

// Card #683/#770: the multipart body of "Document toevoegen": `kind`, `file` and, for the document
// of a traveller, `person_id`. The file name and type the browser sends are never used (the stored
// name is made on the server).

const formSchema = z.object({
  kind: z.enum(ADDABLE_DOCUMENT_KINDS),
  personId: z.uuid().nullable(),
  file: z.instanceof(File),
});

export function parseAddDocumentForm(formData: FormData | null): AddDocumentForm | null {
  if (!formData) {
    return null;
  }
  const parsed = formSchema.safeParse({
    kind: formData.get('kind'),
    personId: formData.get('person_id'),
    file: formData.get('file'),
  });
  return parsed.success ? parsed.data : null;
}
