import 'server-only';

import {
  createHajjRegistration,
  listHajjDraftFiles,
  removeHajjDraftFiles,
} from '@/lib/repositories/hajj-registration-repository';

import { hajjDraftFolder, isOwnDraftDocumentPath } from './draft-paths';
import { isUsableHajjDraft } from './draft-service';
import { computeRegistrationWarnings, type HajjRegistrationWarning } from './registration-warnings';
import { mapCreateRegistrationError } from './rpc-error-mapping';

import type { HajjSeasonRow } from '@/lib/repositories/hajj-season-repository';
import type {
  HajjPersonInput,
  HajjRegistrationInput,
} from '@/lib/validations/hajj-registration.schema';

// Card #683: stores one public registration through rpc_create_hajj_registration. The draft (the
// uploads) is checked here because the RPC does not check its token or its expiry.

export type SubmitHajjRegistrationOutcome =
  | {
      kind: 'created';
      registrationId: string;
      registrationNumber: string;
      warnings: HajjRegistrationWarning[];
    }
  | { kind: 'invalid'; fields?: Record<string, string> }
  | { kind: 'draft_expired' }
  | { kind: 'duplicate' }
  | { kind: 'not_found' }
  | { kind: 'failed' };

function lowerOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed.toLowerCase() : null;
}

function toRpcPerson(person: HajjPersonInput, index: number): Record<string, unknown> {
  const isAdult = person.person_type === 'adult';
  return {
    sort_order: index,
    person_type: person.person_type,
    relationship: person.relationship,
    is_main_applicant: person.is_main_applicant,
    first_name: person.first_name,
    last_name: person.last_name,
    gender: person.gender,
    date_of_birth: person.date_of_birth,
    nationality: person.nationality,
    email: isAdult ? lowerOrNull(person.email) : null,
    phone: isAdult ? (person.phone?.trim() ?? null) : null,
    nusuk_account_email: isAdult ? lowerOrNull(person.nusuk_account_email) : null,
    passport_number: person.passport_number,
    passport_expiry_date: person.passport_expiry_date,
    passport_path: person.passport_path ?? null,
    photo_path: person.photo_path ?? null,
  };
}

export function toCreateRegistrationPayload(
  input: HajjRegistrationInput,
  now: Date,
): Record<string, unknown> {
  return {
    source: 'public',
    contact: input.contact,
    address: input.address,
    emergency: input.emergency,
    persons: input.persons.map(toRpcPerson),
    remarks: input.remarks?.trim() || null,
    consent_at: now.toISOString(),
  };
}

function documentPathsOf(input: HajjRegistrationInput): string[] {
  return input.persons.flatMap((person) =>
    [person.passport_path, person.photo_path].filter((path): path is string => !!path),
  );
}

/** Every path must be one this flow handed out for this draft, of the right kind. */
export function hasOnlyOwnDraftPaths(input: HajjRegistrationInput, draftId: string): boolean {
  return input.persons.every(
    (person) =>
      (!person.passport_path ||
        isOwnDraftDocumentPath(person.passport_path, draftId, 'passport')) &&
      (!person.photo_path || isOwnDraftDocumentPath(person.photo_path, draftId, 'pasfoto')),
  );
}

type DraftCheck = { draftId: string | null } | { failure: SubmitHajjRegistrationOutcome };

async function checkDraft(input: HajjRegistrationInput, seasonId: string): Promise<DraftCheck> {
  if (!documentPathsOf(input).length) {
    return { draftId: null };
  }
  if (!input.draft_id || !input.draft_token) {
    return { failure: { kind: 'draft_expired' } };
  }
  if (!hasOnlyOwnDraftPaths(input, input.draft_id)) {
    return { failure: { kind: 'invalid' } };
  }
  const usable = await isUsableHajjDraft({
    seasonId,
    draftId: input.draft_id,
    token: input.draft_token,
  });
  return usable ? { draftId: input.draft_id } : { failure: { kind: 'draft_expired' } };
}

// Photos replaced in the wizard stay behind in the draft folder. Once the registration holds its
// draft the purge never touches it, so remove what the registration does not reference.
async function removeReplacedUploads(draftId: string, keptPaths: string[]): Promise<void> {
  try {
    const kept = new Set(keptPaths);
    const stale = (await listHajjDraftFiles(hajjDraftFolder(draftId))).filter(
      (path) => !kept.has(path),
    );
    await removeHajjDraftFiles(stale);
  } catch (error) {
    console.error('[hajj-registration] cleanup of replaced uploads failed', error);
  }
}

export async function submitHajjRegistration(input: {
  season: HajjSeasonRow;
  registration: HajjRegistrationInput;
  now?: Date;
}): Promise<SubmitHajjRegistrationOutcome> {
  const draft = await checkDraft(input.registration, input.season.id);
  if ('failure' in draft) {
    return draft.failure;
  }
  const now = input.now ?? new Date();
  const result = await createHajjRegistration({
    seasonId: input.season.id,
    draftId: draft.draftId,
    payload: toCreateRegistrationPayload(input.registration, now),
  });
  if (!result.ok) {
    console.error('[hajj-registration] rpc_create_hajj_registration refused', result.errorMessage);
    return { kind: mapCreateRegistrationError(result.errorMessage) };
  }
  if (draft.draftId) {
    await removeReplacedUploads(draft.draftId, documentPathsOf(input.registration));
  }
  return {
    kind: 'created',
    registrationId: result.registration.registration_id,
    registrationNumber: result.registration.registration_number,
    warnings: computeRegistrationWarnings(
      input.registration.persons.map((person, index) => ({ ...person, person_key: index })),
      { expectedStartDate: input.season.expected_start_date, minAge: input.season.min_age },
    ),
  };
}
