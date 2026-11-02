import { VISA_DOCUMENT_TYPE } from '@/lib/visa/visa-labels';

const UPLOAD_ENDPOINT = '/api/upload/pilgrim-document';
const UPLOAD_FAILED_MESSAGE = 'Het uploaden van het visumdocument is mislukt.';

interface UploadVisaDocumentParams {
  pilgrimId: string;
  file: File;
  documentName: string;
}

interface UploadResponseBody {
  error?: string;
  document?: { id?: string } | null;
}

function buildUploadForm({ pilgrimId, file, documentName }: UploadVisaDocumentParams): FormData {
  const form = new FormData();
  form.append('file', file);
  form.append('pilgrimId', pilgrimId);
  form.append('documentName', documentName);
  form.append('documentType', VISA_DOCUMENT_TYPE);
  return form;
}

async function readBody(response: Response): Promise<UploadResponseBody> {
  try {
    return (await response.json()) as UploadResponseBody;
  } catch {
    return {};
  }
}

/** Uploads a visa document for a pilgrim and returns the new document id. */
export async function uploadVisaDocument(params: UploadVisaDocumentParams): Promise<string> {
  const response = await fetch(UPLOAD_ENDPOINT, { method: 'POST', body: buildUploadForm(params) });
  const body = await readBody(response);
  const documentId = body.document?.id;
  if (!response.ok || !documentId) {
    throw new Error(body.error ?? UPLOAD_FAILED_MESSAGE);
  }
  return documentId;
}
