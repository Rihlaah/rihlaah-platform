import 'server-only';

import { sendHajjAllocation } from '@/lib/email/hajj-allocation';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';

import { personName } from './conversion-mappers';

import type { HajjAllocationMailOutcome, HajjConversionTripRpc } from './conversion-types';
import type { HajjActionRegistration } from '@/lib/repositories/hajj-dashboard-action-repository';

/** The main applicant first, then the order of the registration. */
function travellerNamesOf({ persons }: HajjActionRegistration): string[] {
  return [...(persons ?? [])]
    .sort(
      (first, second) =>
        Number(second.is_main_applicant) - Number(first.is_main_applicant) ||
        (first.sort_order ?? 0) - (second.sort_order ?? 0),
    )
    .map((person) => personName(person.first_name, person.last_name));
}

// Card #772: the "ingedeeld" mail to the main applicant, on the contact address of the
// registration. Never throws.

export async function mailHajjAllocation(input: {
  organizationId: string;
  registration: HajjActionRegistration;
  trip: HajjConversionTripRpc;
}): Promise<HajjAllocationMailOutcome> {
  const { organizationId, registration, trip } = input;
  if (!registration.contact_email) {
    return 'no_address';
  }
  try {
    const { branding } = await getOrganizationBranding(organizationId);
    const { success } = await sendHajjAllocation({
      to: registration.contact_email,
      organizationId,
      props: {
        branding,
        contactName: personName(registration.contact_first_name, registration.contact_last_name),
        registrationNumber: registration.registration_number,
        tripName: trip.name,
        startDate: trip.start_date,
        endDate: trip.end_date,
        travellerNames: travellerNamesOf(registration),
      },
    });
    return success ? 'sent' : 'failed';
  } catch (error: unknown) {
    console.error(`[hajj-conversion] allocation mail for ${registration.id} failed`, error);
    return 'failed';
  }
}
