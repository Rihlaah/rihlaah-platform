import 'server-only';

import { updateHajjRegistration } from '@/lib/repositories/hajj-dashboard-action-repository';
import { personName } from '@/lib/services/hajj-conversion/conversion-mappers';

import { HajjRegistrationActionError } from './action-error';
import { registrationEditSchema } from './edit-schema';
import { type HajjOrganizerCaller, openHajjRegistration } from './open-registration';
import { refusalWithPassport } from './passport-refusal';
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
    // Card #860: the form let a blank number of the main applicant pass; one that is stored stays.
    if (result.code === 'INVALID_PAYLOAD' && !parsed.data.persons[0].passportNumber) {
      throw new HajjRegistrationActionError('INVALID_PAYLOAD', ['persons.0.passportNumber']);
    }
    const names = parsed.data.persons.map(({ firstName, lastName }) =>
      personName(firstName, lastName),
    );
    throw refusalWithPassport(result, names, (index) => `persons.${index}.passportNumber`);
  }
}
