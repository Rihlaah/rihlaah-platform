import { throwIfAppDisabled } from '@/lib/auth/app-disabled';
import {
  ensurePublicUser,
  provisionPilgrimLogin,
} from '@/lib/services/pilgrim/pilgrim-account-service';

import { AmendmentLoginError } from './amendment-apply-errors';

import type { AmendmentRequest } from './amendment-request.schema';

interface LoginCandidate {
  /** client_ref for an added person, booking_pilgrim_id for a replacing one. */
  key: string;
  email: string | null | undefined;
  firstName: string;
  lastName: string;
}

function loginCandidates(request: AmendmentRequest): LoginCandidate[] {
  const added = request.add.map((person) => ({
    key: person.client_ref,
    email: person.email,
    firstName: person.first_name,
    lastName: person.last_name,
  }));
  const replacing = request.replace.map((person) => ({
    key: person.booking_pilgrim_id,
    email: person.email,
    firstName: person.first_name,
    lastName: person.last_name,
  }));
  return [...added, ...replacing];
}

async function createLogin(candidate: LoginCandidate, organizationId: string): Promise<string> {
  const email = candidate.email?.trim() ?? '';
  const login = await provisionPilgrimLogin(email, organizationId);
  await ensurePublicUser({
    login,
    organizationId,
    email,
    firstName: candidate.firstName.trim(),
    lastName: candidate.lastName.trim(),
  });
  return login.authUserId;
}

/**
 * Same as the completion flow: provision the login through the backend (card #587) and
 * ensure the public user for every added / replacing person WITH an email. Returns
 * auth_user_id per person key, persons without an email are absent (the payload then
 * carries null). Errors never carry the email (the underlying messages may contain it),
 * only a generic AmendmentLoginError.
 */
export async function createAmendmentLogins(
  request: AmendmentRequest,
  organizationId: string,
): Promise<Record<string, string | null>> {
  const withEmail = loginCandidates(request).filter((candidate) => candidate.email?.trim());
  try {
    const entries = await Promise.all(
      withEmail.map(
        async (candidate) => [candidate.key, await createLogin(candidate, organizationId)] as const,
      ),
    );
    return Object.fromEntries(entries);
  } catch (error) {
    console.error(
      '[amendment-logins] could not create a login:',
      error instanceof Error ? error.name : 'unknown',
    );
    throwIfAppDisabled(error);
    throw new AmendmentLoginError();
  }
}
