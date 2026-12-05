export interface HashRecoveryTokens {
  accessToken: string;
  refreshToken: string;
}

/**
 * Parses recovery tokens out of a URL hash fragment such as
 * "#access_token=...&refresh_token=...&type=recovery".
 * Returns null when the fragment is empty or either token is missing.
 */
export function parseHashRecoveryTokens(hash: string): HashRecoveryTokens | null {
  if (!hash || !hash.includes('access_token')) {
    return null;
  }

  const normalizedHash = hash.startsWith('#') ? hash.substring(1) : hash;
  const params = new URLSearchParams(normalizedHash);
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');

  if (!accessToken || !refreshToken) {
    return null;
  }

  return { accessToken, refreshToken };
}
