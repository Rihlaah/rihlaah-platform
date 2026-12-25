import type { HajjDocumentKind } from '@/lib/repositories/secure-document-repository';

// Card #683/#770, "Document toevoegen": what the route hands the service and what it gets back. A
// caller who may not see the registration gets an OrganizerNotFoundError (404), never an outcome.

export interface AddDocumentRequest {
  authHeader: string | null;
  organizationId?: string | null;
  registrationId: string;
  /** Read only after the caller is known to be allowed; null when the body is not a form. */
  readForm: () => Promise<FormData | null>;
}

export interface AddDocumentForm {
  kind: HajjDocumentKind;
  /** Null: the main applicant. */
  personId: string | null;
  file: File;
}

export type AddDocumentOutcome =
  | { kind: 'added' }
  | { kind: 'rate_limited'; retryAfterSeconds: number }
  | { kind: 'invalid_request' }
  | { kind: 'invalid_file'; message: string }
  | { kind: 'storage_failed' };
