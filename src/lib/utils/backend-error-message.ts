import { UPLOAD_TOO_LARGE_MESSAGE } from '@/lib/utils/prepare-upload-file';

export const GENERIC_ERROR_MESSAGE = 'Er is een fout opgetreden. Probeer het later opnieuw.';

// Backend refusals answer { code, error } where `error` is already Dutch.
// Anything else (no body, non-JSON, no string) falls back to the generic text.
export async function readBackendErrorMessage(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  return typeof body?.error === 'string' && body.error ? body.error : GENERIC_ERROR_MESSAGE;
}

const PAYLOAD_TOO_LARGE_STATUS = 413;

// Upload routes answer { error } themselves, but the hosting platform answers
// an oversized body with a plain-text 413 before the route runs.
export async function readUploadErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  if (response.status === PAYLOAD_TOO_LARGE_STATUS) {
    return UPLOAD_TOO_LARGE_MESSAGE;
  }
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  return typeof body?.error === 'string' && body.error ? body.error : fallback;
}
