import 'server-only';

import {
  fetchHajjActionRegistration,
  type HajjActionRegistration,
} from '@/lib/repositories/hajj-dashboard-action-repository';
import { fetchOrganizationHajjEnabled } from '@/lib/repositories/hajj-dashboard-repository';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';
import { createBearerUserClient } from '@/lib/supabase/bearer';

import { HajjRegistrationActionError } from './action-error';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #770: the gate every organiser write passes before the service role is used: sign-in, module
// on, and a read of the registration as the signed-in user, limited to the organisation of the
// sign-in. An admin reads every organisation, hence the explicit filter.

const BEARER_PREFIX = 'Bearer ';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND_MESSAGE = 'Not found';

export interface HajjOrganizerCaller {
  authHeader: string | null;
  organizationId?: string | null;
}

export interface HajjOrganizerSession {
  client: SupabaseClient;
  organizationId: string;
  /** The auth user, for rate limits. */
  userId: string;
}

/** Sign-in and module on. A switched-off module is named, so the organiser knows why. */
export async function openHajjOrganizerSession(
  caller: HajjOrganizerCaller,
): Promise<HajjOrganizerSession> {
  const { organizationId, userId } = await authenticateOrganizer(
    caller.authHeader,
    caller.organizationId,
  );
  const client = createBearerUserClient((caller.authHeader ?? '').slice(BEARER_PREFIX.length));
  if (!(await fetchOrganizationHajjEnabled(client, organizationId))) {
    throw new HajjRegistrationActionError('HAJJ_MODULE_DISABLED');
  }
  return { client, organizationId, userId };
}

export interface HajjOpenedRegistration extends HajjOrganizerSession {
  registration: HajjActionRegistration;
}

export async function openHajjRegistration(
  request: HajjOrganizerCaller & { registrationId: string },
): Promise<HajjOpenedRegistration> {
  if (!UUID_PATTERN.test(request.registrationId)) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  const session = await openHajjOrganizerSession(request);
  const registration = await fetchHajjActionRegistration(session.client, {
    registrationId: request.registrationId,
    organizationId: session.organizationId,
  });
  if (!registration) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  return { ...session, registration };
}
