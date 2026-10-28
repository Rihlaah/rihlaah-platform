export const GENERIC_ERROR_MESSAGE = 'Er is een fout opgetreden. Probeer het later opnieuw.';

// Backend refusals answer { code, error } where `error` is already Dutch.
// Anything else (no body, non-JSON, no string) falls back to the generic text.
export async function readBackendErrorMessage(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  return typeof body?.error === 'string' && body.error ? body.error : GENERIC_ERROR_MESSAGE;
}
