import { unverifiedClaimsOf } from './access-token-claims';

const BEARER_TOKEN = /^bearer\s+(\S.*)$/i;

/**
 * Card #818: a request with a session cookie and a Bearer token must carry one login in both. The
 * proxy judges the cookie and the route judges the token, so two logins would let one pass the
 * proxy for the other. The route still verifies the token: a forged one gets no further there.
 */
export function isBearerOfOtherLogin(
  authorizationHeader: string | null,
  cookieAuthUserId: string,
): boolean {
  const token = BEARER_TOKEN.exec(authorizationHeader ?? '')?.[1];
  return token !== undefined && unverifiedClaimsOf(token)?.sub !== cookieAuthUserId;
}
