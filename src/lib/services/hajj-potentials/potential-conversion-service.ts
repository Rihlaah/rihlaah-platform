import 'server-only';

import {
  convertPotentialRow,
  fetchPotentialSeason,
  type HajjPotentialRow,
  type HajjPotentialSeasonRow,
} from '@/lib/repositories/hajj-potential-repository';
import {
  listHajjDraftFiles,
  removeHajjDraftFiles,
} from '@/lib/repositories/hajj-registration-repository';
import { documentRequirementOf } from '@/lib/services/hajj/document-requirement';
import { mergeSeasonContent } from '@/lib/services/hajj/resolve-season-content';
import { hajjDraftFolder } from '@/lib/services/hajj-registration/draft-paths';
import { toCreateRegistrationPayload } from '@/lib/services/hajj-registration/registration-submit-service';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import { refusalWithPassport } from '@/lib/services/hajj-registration-actions/passport-refusal';
import { isHajjRefusalCode } from '@/lib/services/hajj-registration-actions/refusals';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';
import { normalizeHajjFeatures } from '@/lib/types/hajj-season-features';

import { openHajjPotential, type PotentialActionRequest } from './potential-action-service';
import { parsePotentialRegistration } from './potential-conversion';
import { mergeFields } from './potential-fields';

import type { HajjOrganizerRegistrationInput } from '@/lib/validations/hajj-registration.schema';

// Card #860: "Verplaatsen naar aanmeldingen". The season's rules check the merged fields, then
// rpc_convert_hajj_potential creates the registration and links the potential in one transaction.

const DRAFT_GONE_CODES = ['DRAFT_NOT_FOUND', 'DRAFT_ALREADY_USED'];

function rulesOf(season: HajjPotentialSeasonRow) {
  return {
    maxPersons: season.max_persons,
    passportCopyRequirement: documentRequirementOf(season.passport_copy_requirement),
    photoRequirement: documentRequirementOf(season.photo_requirement),
    features: normalizeHajjFeatures(season.features),
    customQuestions: mergeSeasonContent(season.content).customQuestions,
  };
}

function registrationOf(potential: HajjPotentialRow, season: HajjPotentialSeasonRow) {
  const result = parsePotentialRegistration(
    {
      fields: mergeFields(potential.typed ?? {}, potential.corrections ?? {}),
      draftId: potential.draft_id,
      photoPath: potential.photo_path,
      passportPath: potential.passport_path,
    },
    rulesOf(season),
  );
  if (!result.success) {
    throw new HajjRegistrationActionError('INVALID_PAYLOAD', result.fields);
  }
  return result.data;
}

function refusalOf(
  { errorMessage, details }: { errorMessage: string; details: string | null },
  input: HajjOrganizerRegistrationInput,
): Error {
  const message = errorMessage.trim();
  if (message === 'POTENTIAL_NOT_FOUND') {
    return new OrganizerNotFoundError('Not found');
  }
  if (DRAFT_GONE_CODES.includes(message)) {
    return new HajjRegistrationActionError('INVALID_DOCUMENT_PATH');
  }
  if (!isHajjRefusalCode(message)) {
    return new Error(`Moving a Hajj potential failed: ${errorMessage}`);
  }
  return refusalWithPassport(
    { code: message, details },
    [`${input.first_name} ${input.last_name}`],
    () => 'passport_number',
  );
}

// Photos the customer replaced stay behind in the draft folder; once the registration holds the
// draft the purge never touches it, as after a public submit.
async function removeReplacedUploads(draftId: string, kept: string[]): Promise<void> {
  try {
    const files = await listHajjDraftFiles(hajjDraftFolder(draftId));
    await removeHajjDraftFiles(files.filter((path) => !kept.includes(path)));
  } catch (error) {
    console.error('[hajj-potentials] cleanup of replaced uploads failed', error);
  }
}

export async function convertHajjPotential(
  request: PotentialActionRequest,
): Promise<{ id: string; registrationNumber: string }> {
  const { client, organizationId, potential } = await openHajjPotential(request);
  const season = await fetchPotentialSeason(client, organizationId, potential.season_id);
  if (!season) {
    throw new OrganizerNotFoundError('Not found');
  }
  const input = registrationOf(potential, season);
  const result = await convertPotentialRow({
    potentialId: potential.id,
    organizationId,
    payload: { ...toCreateRegistrationPayload(input, new Date()), source: 'manual' },
  });
  if (!result.ok) {
    throw refusalOf(result, input);
  }
  const kept = [input.passport_path, input.photo_path].filter((path): path is string => !!path);
  if (potential.draft_id && kept.length) {
    await removeReplacedUploads(potential.draft_id, kept);
  }
  return {
    id: result.registration.registration_id,
    registrationNumber: result.registration.registration_number,
  };
}
