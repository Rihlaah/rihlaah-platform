import 'server-only';

import { previewHajjConversionRpc } from '@/lib/repositories/hajj-conversion-repository';
import {
  fetchPilgrimLogins,
  type PilgrimLogin,
} from '@/lib/repositories/hajj-traveller-repository';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import {
  type HajjOrganizerCaller,
  openHajjRegistration,
} from '@/lib/services/hajj-registration-actions/open-registration';

import { personName, toConversionTrip, toMissingDetails } from './conversion-mappers';

import type {
  HajjConversionPreview,
  HajjConversionPreviewRpc,
  HajjPreviewAccount,
  HajjPreviewPerson,
  HajjPreviewPersonRpc,
} from './conversion-types';
import type {
  HajjActionPerson,
  HajjActionRegistration,
} from '@/lib/repositories/hajj-dashboard-action-repository';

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

type AccountFor = (person: HajjPreviewPersonRpc) => HajjPreviewAccount;

/**
 * The account of an existing pilgrim, or null when the entered address decides. A login a dependant
 * shares with the main applicant is not their own, and keeps the conversion from writing an address.
 */
function existingAccount(
  existing: PilgrimLogin | undefined,
  mainAuthUserId: string | null,
): HajjPreviewAccount | null {
  if (existing?.email) {
    return 'own';
  }
  if (!existing?.auth_user_id) {
    return null;
  }
  return existing.auth_user_id === mainAuthUserId ? 'linked' : 'own';
}

/**
 * The rule of the conversion: an address or a login of their own, else the main applicant's login.
 * The main applicant always has the contact address.
 */
function accountRule(
  persons: HajjPreviewPersonRpc[],
  entered: HajjActionPerson[],
  logins: PilgrimLogin[],
): AccountFor {
  const addresses = new Map(entered.map((person) => [person.id, person.email?.trim()]));
  const byId = new Map(logins.map((login) => [login.id, login]));
  const existingOf = (person?: HajjPreviewPersonRpc) => byId.get(person?.matched_pilgrim?.id ?? '');
  const main = existingOf(persons.find((person) => person.is_main_applicant));
  return (person) => {
    if (person.is_main_applicant) {
      return 'own';
    }
    const known = existingAccount(existingOf(person), main?.auth_user_id ?? null);
    return known ?? (addresses.get(person.person_id) ? 'own' : 'linked');
  };
}

/** The room type when everyone has the same one. */
function commonRoomType(persons: HajjPreviewPerson[]): string | null {
  const [first, ...others] = new Set(persons.map((person) => person.roomType));
  return others.length === 0 ? (first ?? null) : null;
}

interface PreviewContext {
  registration: HajjActionRegistration;
  accountFor: AccountFor;
}

function toPerson(
  person: HajjPreviewPersonRpc,
  { registration, accountFor }: PreviewContext,
): HajjPreviewPerson {
  const name = personName(person.first_name, person.last_name);
  const entered = registration.persons?.find(({ id }) => id === person.person_id);
  const isMain = person.is_main_applicant;
  return {
    personId: person.person_id,
    name,
    firstName: person.first_name ?? '',
    email: (isMain ? registration.contact_email : entered?.email) || null,
    relationship: isMain ? null : (entered?.relationship ?? null),
    isMainApplicant: isMain,
    roomType: person.room_type,
    match: toMatch(person, name),
    alreadyOnTrip: person.already_on_trip,
    account: accountFor(person),
  };
}

function toPreview(data: HajjConversionPreviewRpc, context: PreviewContext): HajjConversionPreview {
  const { registration } = context;
  const persons = data.persons.map((person) => toPerson(person, context));
  return {
    registrationNumber: registration.registration_number,
    name:
      persons.find((person) => person.isMainApplicant)?.name ||
      personName(registration.contact_first_name, registration.contact_last_name),
    seasonId: registration.season_id,
    packageName: registration.package?.name ?? null,
    roomType: commonRoomType(persons),
    trip: data.trip ? toConversionTrip(data.trip) : null,
    persons,
    missing: toMissingDetails(data.missing, registration.persons ?? []),
  };
}

export async function previewHajjConversion(
  request: HajjOrganizerCaller & { registrationId: string },
): Promise<HajjConversionPreview> {
  const { client, organizationId, registration } = await openHajjRegistration(request);
  const result = await previewHajjConversionRpc(registration.id);
  if (!result.ok) {
    throw new HajjRegistrationActionError(result.code);
  }
  const { persons } = result.data;
  const pilgrimIds = persons.flatMap((person) => person.matched_pilgrim?.id ?? []);
  const logins = pilgrimIds.length
    ? await fetchPilgrimLogins(client, { pilgrimIds, organizationId })
    : [];
  const accountFor = accountRule(persons, registration.persons ?? [], logins);
  return toPreview(result.data, { registration, accountFor });
}
