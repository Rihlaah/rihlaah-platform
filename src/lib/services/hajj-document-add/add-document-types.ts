import type { HajjDocumentKind } from '@/lib/repositories/secure-document-repository';

// Card #683, "Document toevoegen": what the route hands the service and what it gets back. A caller
// who may not see the registration gets an OrganizerNotFoundError (404), never an outcome.

export interface AddDocumentRequest {
  authHeader: string | null;
  organizationId?: string | null;
  registrationId: string;
  /** Read only after the caller is known to be allowed; null when the body is not a form. */
  readForm: () => Promise<FormData | null>;
}

export interface AddDocumentForm {
  kind: HajjDocumentKind;
  file: File;
}

export type AddDocumentOutcome =
  | { kind: 'added' }
  | { kind: 'rate_limited'; retryAfterSeconds: number }
  | { kind: 'invalid_request' }
  | { kind: 'not_requested' }
  | { kind: 'already_present' }
  | { kind: 'invalid_file'; message: string }
  | { kind: 'lost_race' }
  | { kind: 'storage_failed' };
