import 'server-only';

import { previewHajjConversionRpc } from '@/lib/repositories/hajj-conversion-repository';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import {
  type HajjOrganizerCaller,
  openHajjRegistration,
} from '@/lib/services/hajj-registration-actions/open-registration';

import { personName, toConversionTrip, toMissingDetails } from './conversion-mappers';

import type {
  HajjConversionPreview,
  HajjConversionPreviewRpc,
  HajjPreviewPerson,
  HajjPreviewPersonRpc,
} from './conversion-types';

// Card #772: what "Omzetten naar reis" would do, for the check screen.

function comparableName(name: string): string {
  return name.toLocaleLowerCase('nl').replace(/\s+/g, ' ').trim();
}

/**
 * A match on the e-mail address alone overwrites the name, birth date and passport of the existing
 * pilgrim, so another name is a warning. The other ways of matching compare the name themselves, or
 * found the pilgrim of an earlier conversion of this registration.
 */
function toMatch(person: HajjPreviewPersonRpc, name: string): HajjPreviewPerson['match'] {
  const matched = person.matched_pilgrim;
  if (!matched) {
    return null;
  }
  const matchedName = personName(matched.first_name, matched.last_name);
  const nameDiffers =
    matched.matched_by === 'email' && comparableName(matchedName) !== comparableName(name);
  return { name: matchedName, by: matched.matched_by, nameDiffers };
}

function toPerson(person: HajjPreviewPersonRpc): HajjPreviewPerson {
  const name = personName(person.first_name, person.last_name);
  return {
    personId: person.person_id,
    name,
    isMainApplicant: person.is_main_applicant,
    roomType: person.room_type,
    match: toMatch(person, name),
    alreadyOnTrip: person.already_on_trip,
  };
}

function toPreview(data: HajjConversionPreviewRpc): HajjConversionPreview {
  const persons = data.persons.map(toPerson);
  const names = new Map(persons.map((person) => [person.personId, person.name]));
  return {
    trip: data.trip ? toConversionTrip(data.trip) : null,
    persons,
    missing: toMissingDetails(data.missing, names),
  };
}

export async function previewHajjConversion(
  request: HajjOrganizerCaller & { registrationId: string },
): Promise<HajjConversionPreview> {
  const { registration } = await openHajjRegistration(request);
  const result = await previewHajjConversionRpc(registration.id);
  if (!result.ok) {
    throw new HajjRegistrationActionError(result.code);
  }
  return toPreview(result.data);
}
