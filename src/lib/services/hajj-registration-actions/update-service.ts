import 'server-only';

import { updateHajjRegistration } from '@/lib/repositories/hajj-dashboard-action-repository';

import { HajjRegistrationActionError } from './action-error';
import { registrationEditSchema } from './edit-schema';
import { type HajjOrganizerCaller, openHajjRegistration } from './open-registration';
import { toUpdatePayload } from './update-payload';

// Card #770: one save of the whole registration. The answer of the database function is not passed
// on: the page reads the registration again.

export interface HajjUpdateRequest extends HajjOrganizerCaller {
  registrationId: string;
  body: unknown;
}

export async function saveHajjRegistration(request: HajjUpdateRequest): Promise<void> {
  const { organizationId, registration } = await openHajjRegistration(request);
  const parsed = registrationEditSchema.safeParse(request.body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.'));
    throw new HajjRegistrationActionError('INVALID_PAYLOAD', fields);
  }
  const result = await updateHajjRegistration({
    registrationId: registration.id,
    organizationId,
    payload: toUpdatePayload(parsed.data),
  });
  if (!result.ok) {
    throw new HajjRegistrationActionError(result.code);
  }
}
