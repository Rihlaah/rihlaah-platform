// Card #683: rpc_create_hajj_registration raises fixed MESSAGE codes (schema-final.md). They become
// one of a few outcomes; the raw message never reaches the visitor.

export type CreateRegistrationFailure =
  'duplicate' | 'draft_expired' | 'invalid' | 'not_found' | 'failed';

const FAILURE_BY_RPC_MESSAGE: Record<string, CreateRegistrationFailure> = {
  DUPLICATE_NUSUK_EMAIL: 'duplicate',
  DUPLICATE_PASSPORT: 'duplicate',
  // The same draft submitted twice (a double click or a retry): the booker is already registered.
  DRAFT_ALREADY_USED: 'duplicate',
  DRAFT_NOT_FOUND: 'draft_expired',
  INVALID_PAYLOAD: 'invalid',
  INVALID_DOCUMENT_PATH: 'invalid',
  SEASON_NOT_FOUND: 'not_found',
};

export function mapCreateRegistrationError(message: string): CreateRegistrationFailure {
  return FAILURE_BY_RPC_MESSAGE[message.trim()] ?? 'failed';
}
