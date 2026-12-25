import 'server-only';

import { updateHajjRegistration } from '@/lib/repositories/hajj-dashboard-action-repository';

import { HajjRegistrationActionError } from './action-error';
import { registrationEditSchema } from './edit-schema';
import { type HajjOrganizerCaller, openHajjRegistration } from './open-registration';
import { toUpdatePayload } from './update-payload';

// Card #770: one save of the whole registration. The answer of the database function is not passed
// on: the page reads the registration again. The save sends every traveller, so one made from data
// older than the customer's last save would remove what the customer added; it is refused.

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
  if (parsed.data.customerUpdatedAt !== registration.customer_updated_at) {
    throw new HajjRegistrationActionError('CHANGED_BY_CUSTOMER');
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
