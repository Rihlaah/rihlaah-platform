import 'server-only';

import { z } from 'zod';

import { fetchHajjSeasonRows } from '@/lib/repositories/hajj-dashboard-repository';
import { createHajjRegistration } from '@/lib/repositories/hajj-registration-repository';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

import { HajjRegistrationActionError } from './action-error';
import { passportNumber, requiredText } from './edit-schema';
import { type HajjOrganizerCaller, openHajjOrganizerSession } from './open-registration';
import { isHajjRefusalCode } from './refusals';

// Card #770: the organiser adds a registration by hand, also outside the registration window. It
// holds the main applicant only, with the least the database accepts; the rest is filled in on the
// detail page or by the applicant.

const addSchema = z.object({
  season: requiredText,
  firstName: requiredText,
  lastName: requiredText,
  gender: z.enum(['male', 'female']),
  email: z.string().trim().pipe(z.email()),
  phone: requiredText,
  passportNumber,
});

type ManualRegistration = z.infer<typeof addSchema>;

export interface AddedHajjRegistration {
  id: string;
  registrationNumber: string;
}

function toCreatePayload(added: ManualRegistration) {
  const name = { first_name: added.firstName, last_name: added.lastName };
  const reach = { email: added.email, phone: added.phone };
  return {
    source: 'manual',
    // The database needs a moment of consent: the organiser enters it with the applicant.
    consent_at: new Date().toISOString(),
    companion_count: 0,
    contact: { ...name, ...reach },
    persons: [
      {
        sort_order: 0,
        person_type: 'adult',
        relationship: 'self',
        is_main_applicant: true,
        ...name,
        gender: added.gender,
        passport_number: added.passportNumber,
        ...reach,
      },
    ],
  };
}

function parseAddition(body: unknown): ManualRegistration {
  const parsed = addSchema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.'));
    throw new HajjRegistrationActionError('INVALID_PAYLOAD', fields);
  }
  return parsed.data;
}

function refusalOf(errorMessage: string): Error {
  if (!isHajjRefusalCode(errorMessage)) {
    return new Error(`Adding a Hajj registration failed: ${errorMessage}`);
  }
  const fields = errorMessage === 'DUPLICATE_PASSPORT' ? ['passportNumber'] : undefined;
  return new HajjRegistrationActionError(errorMessage, fields);
}

export async function addHajjRegistration(
  request: HajjOrganizerCaller & { body: unknown },
): Promise<AddedHajjRegistration> {
  const { client, organizationId } = await openHajjOrganizerSession(request);
  const added = parseAddition(request.body);
  const seasons = await fetchHajjSeasonRows(client, organizationId);
  const season = seasons.find((row) => row.slug === added.season);
  if (!season) {
    throw new OrganizerNotFoundError('Not found');
  }
  const result = await createHajjRegistration({
    seasonId: season.id,
    draftId: null,
    payload: toCreatePayload(added),
  });
  if (!result.ok) {
    throw refusalOf(result.errorMessage);
  }
  return {
    id: result.registration.registration_id,
    registrationNumber: result.registration.registration_number,
  };
}
