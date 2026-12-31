import 'server-only';

import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';
import {
  createHajjRegistration,
  listHajjDraftFiles,
  removeHajjDraftFiles,
} from '@/lib/repositories/hajj-registration-repository';
import { HAJJ_MAIN_BOOKER_PERSON_KEY } from '@/lib/validations/hajj-registration.schema';
import { DUTCH_VALIDATION } from '@/lib/validations/hajj-registration-dutch';
import { extrasOf } from '@/lib/validations/hajj-registration-feature-rules';

import { hajjDraftFolder, isOwnDraftDocumentPath } from './draft-paths';
import { isUsableHajjDraft } from './draft-service';
import { mapCreateRegistrationError } from './rpc-error-mapping';

import type { Translate } from '@/lib/i18n/translate';
import type { HajjSeasonRow } from '@/lib/repositories/hajj-season-repository';
import type {
  HajjOrganizerRegistrationInput,
  HajjRegistrationInput,
} from '@/lib/validations/hajj-registration.schema';

// Card #683 (round 2): stores one short public registration through rpc_create_hajj_registration:
// the main booker as the contact and as the only person, plus the number of co-travellers. The
// draft (the uploads) is checked here because the RPC does not check its token or its expiry.

/** Whose number is used already: the traveller as typed (card #764). */
interface DuplicatePassport {
  number: string;
  name: string;
}

export type SubmitHajjRegistrationOutcome =
  | { kind: 'created'; registrationId: string; registrationNumber: string }
  | { kind: 'invalid'; fields?: Record<string, string> }
  | { kind: 'draft_expired' }
  | { kind: 'duplicate'; passport?: DuplicatePassport }
  | { kind: 'not_found' }
  | { kind: 'failed' };

function toMainBooker(input: HajjOrganizerRegistrationInput): Record<string, unknown> {
  return {
    sort_order: HAJJ_MAIN_BOOKER_PERSON_KEY,
    person_type: 'adult',
    relationship: 'self',
    is_main_applicant: true,
    first_name: input.first_name,
    last_name: input.last_name,
    gender: input.gender,
    email: input.registered_for === 'other' ? null : input.email,
    phone: input.registered_for === 'other' ? null : input.phone,
    passport_number: input.passport_number,
    ...(input.nationality ? { nationality: input.nationality } : {}),
    ...(input.passport_expiry_date ? { passport_expiry_date: input.passport_expiry_date } : {}),
    passport_path: input.passport_path ?? null,
    photo_path: input.photo_path ?? null,
  };
}

// Registering for someone else: the form's e-mail and phone are the contact person's, with their
// own name; the traveller is the person (card #763).
function contactOf(input: HajjOrganizerRegistrationInput): Record<string, unknown> {
  const forOther = input.registered_for === 'other';
  return {
    first_name: forOther ? input.contact_first_name : input.first_name,
    last_name: forOther ? input.contact_last_name : input.last_name,
    email: input.email,
    phone: input.phone,
  };
}

/** The RPC payload (schema-final.md, short registration): no address, emergency or remarks. */
export function toCreateRegistrationPayload(
  input: HajjOrganizerRegistrationInput,
  now: Date,
): Record<string, unknown> {
  return {
    source: 'public',
    contact: contactOf(input),
    persons: [toMainBooker(input)],
    companion_count: input.companion_count,
    consent_at: now.toISOString(),
    ...(Object.keys(extrasOf(input)).length ? { extras: extrasOf(input) } : {}),
  };
}

function documentPathsOf(input: HajjRegistrationInput): string[] {
  return [input.passport_path, input.photo_path].filter((path): path is string => !!path);
}

/**
 * The photos whose path is not one this flow handed out for this draft, of the right kind, with
 * the message the form shows next to them (the visitor adds them again).
 */
export function foreignDraftPathFields(
  input: HajjRegistrationInput,
  draftId: string,
  translate: Translate = DUTCH_VALIDATION,
): Record<string, string> {
  const fields: Record<string, string> = {};
  if (input.passport_path && !isOwnDraftDocumentPath(input.passport_path, draftId, 'passport')) {
    fields.passport_path = translate('passportAgain');
  }
  if (input.photo_path && !isOwnDraftDocumentPath(input.photo_path, draftId, 'pasfoto')) {
    fields.photo_path = translate('photoAgain');
  }
  return fields;
}

type DraftCheck = { draftId: string | null } | { failure: SubmitHajjRegistrationOutcome };

interface DraftCheckContext {
  seasonId: string;
  now: Date;
  translate: Translate;
}

async function checkDraft(
  input: HajjRegistrationInput,
  { seasonId, now, translate }: DraftCheckContext,
): Promise<DraftCheck> {
  if (!documentPathsOf(input).length) {
    return { draftId: null };
  }
  if (!input.draft_id || !input.draft_token) {
    return { failure: { kind: 'draft_expired' } };
  }
  const foreignFields = foreignDraftPathFields(input, input.draft_id, translate);
  if (Object.keys(foreignFields).length) {
    return { failure: { kind: 'invalid', fields: foreignFields } };
  }
  const usable = await isUsableHajjDraft({
    seasonId,
    draftId: input.draft_id,
    token: input.draft_token,
    now,
  });
  return usable ? { draftId: input.draft_id } : { failure: { kind: 'draft_expired' } };
}

// Photos replaced in the form stay behind in the draft folder. Once the registration holds its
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

function refusalOf(
  errorMessage: string,
  registration: HajjRegistrationInput,
): SubmitHajjRegistrationOutcome {
  if (errorMessage.trim() !== 'DUPLICATE_PASSPORT') {
    return { kind: mapCreateRegistrationError(errorMessage) };
  }
  const { passport_number: number, first_name, last_name } = registration;
  return { kind: 'duplicate', passport: { number, name: `${first_name} ${last_name}` } };
}

export async function submitHajjRegistration(input: {
  season: HajjSeasonRow;
  registration: HajjRegistrationInput;
  now?: Date;
  /** Translator for `hajj.public.validation`; Dutch without one. */
  translate?: Translate;
}): Promise<SubmitHajjRegistrationOutcome> {
  const now = input.now ?? new Date();
  const draft = await checkDraft(input.registration, {
    seasonId: input.season.id,
    now,
    translate: input.translate ?? DUTCH_VALIDATION,
  });
  if ('failure' in draft) {
    return draft.failure;
  }
  const result = await createHajjRegistration({
    seasonId: input.season.id,
    draftId: draft.draftId,
    payload: toCreateRegistrationPayload(input.registration, now),
  });
  if (!result.ok) {
    console.error('[hajj-registration] rpc_create_hajj_registration refused', result.errorMessage);
    noteRouteError(new Error(result.errorMessage));
    return refusalOf(result.errorMessage, input.registration);
  }
  if (draft.draftId) {
    await removeReplacedUploads(draft.draftId, documentPathsOf(input.registration));
  }
  return {
    kind: 'created',
    registrationId: result.registration.registration_id,
    registrationNumber: result.registration.registration_number,
  };
}
