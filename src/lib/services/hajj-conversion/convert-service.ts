import 'server-only';

import { convertHajjRegistrationRpc } from '@/lib/repositories/hajj-conversion-repository';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import {
  type HajjOpenedRegistration,
  type HajjOrganizerCaller,
  openHajjRegistration,
} from '@/lib/services/hajj-registration-actions/open-registration';

import { mailHajjAllocation } from './allocation-mail';
import { startHajjAppAccess } from './app-access';
import { alertHajjConversionProblems } from './conversion-alerts';
import { HajjConversionIncompleteError } from './conversion-errors';
import { personName, toConversionTrip, toMissingDetails } from './conversion-mappers';
import { copyHajjDocuments, type HajjDocumentCopy } from './copy-documents';
import { type HajjAccountContext, makeHajjAccount, readHajjLogin } from './person-account';

import type {
  HajjConversionMissingRpc,
  HajjConversionResult,
  HajjConvertedDocument,
  HajjConvertedPersonRpc,
} from './conversion-types';

// Card #772: "Omzetten naar reis". The database makes the pilgrims and links them to the trip in
// one transaction; what follows (files, accounts, mail) is reported per item and never undoes or
// hides the conversion.

type Names = ReadonlyMap<string, string>;

function travellerNames({ registration }: HajjOpenedRegistration): Names {
  return new Map(
    (registration.persons ?? []).map((person) => [
      person.id,
      personName(person.first_name, person.last_name),
    ]),
  );
}

function readMissing(details: string | null): HajjConversionMissingRpc[] {
  try {
    const parsed: unknown = JSON.parse(details ?? '');
    return Array.isArray(parsed) ? (parsed as HajjConversionMissingRpc[]) : [];
  } catch {
    return [];
  }
}

async function convertInDatabase(opened: HajjOpenedRegistration, names: Names) {
  const result = await convertHajjRegistrationRpc({
    registrationId: opened.registration.id,
    actorAuthUserId: opened.userId,
  });
  if (result.ok) {
    return result.data;
  }
  if (result.code === 'REGISTRATION_INCOMPLETE') {
    throw new HajjConversionIncompleteError(toMissingDetails(readMissing(result.details), names));
  }
  throw new HajjRegistrationActionError(result.code);
}

/**
 * One account after the other, the main applicant first: a traveller without an e-mail address is
 * linked to that login.
 */
async function makeAccounts(
  persons: HajjConvertedPersonRpc[],
  context: Omit<HajjAccountContext, 'mainAuthUserId'>,
  names: Names,
) {
  const mainFirst = [...persons].sort(
    (first, second) => Number(second.is_main_applicant) - Number(first.is_main_applicant),
  );
  const results = [];
  let mainAuthUserId: string | null = null;
  for (const person of mainFirst) {
    const account = await makeHajjAccount(person.pilgrim_id, { ...context, mainAuthUserId });
    if (person.is_main_applicant) {
      mainAuthUserId = await readHajjLogin(person.pilgrim_id, context.organizationId);
    }
    results.push({
      personId: person.person_id,
      pilgrimId: person.pilgrim_id,
      name: names.get(person.person_id) ?? '',
      account,
      alreadyOnTrip: person.already_on_trip,
    });
  }
  return results;
}

function toDocumentLine({ pilgrimId: _pilgrimId, ...line }: HajjDocumentCopy) {
  return line satisfies HajjConvertedDocument;
}

/** Converts a registration that was read as the signed-in organiser. */
export async function convertOpenedHajjRegistration(
  opened: HajjOpenedRegistration,
): Promise<HajjConversionResult> {
  const { registration, organizationId, userId } = opened;
  const names = travellerNames(opened);
  const { trip, persons, documents } = await convertInDatabase(opened, names);
  const copies = await copyHajjDocuments(documents, names);
  const context = { organizationId, actorAuthUserId: userId };
  const accounts = await startHajjAppAccess(await makeAccounts(persons, context, names), {
    organizationId,
    tripId: trip.id,
  });
  await alertHajjConversionProblems({
    organizationId,
    registrationNumber: registration.registration_number,
    tripId: trip.id,
    documents: copies,
    persons: accounts,
  });
  return {
    trip: toConversionTrip(trip),
    persons: accounts.map(({ pilgrimId: _pilgrimId, ...person }) => person),
    documents: copies.map(toDocumentLine),
    mail: await mailHajjAllocation({ organizationId, registration, trip }),
  };
}

export async function convertHajjRegistration(
  request: HajjOrganizerCaller & { registrationId: string },
): Promise<HajjConversionResult> {
  return convertOpenedHajjRegistration(await openHajjRegistration(request));
}
