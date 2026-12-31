import 'server-only';

import { NextResponse } from 'next/server';

import { documentRequirementOf } from '@/lib/services/hajj/document-requirement';
import { mergeSeasonContent } from '@/lib/services/hajj/resolve-season-content';
import { linkPotentialQuietly } from '@/lib/services/hajj-potential-capture/link-potential';
import { normalizeHajjFeatures } from '@/lib/types/hajj-season-features';
import {
  parseHajjRegistration,
  toFieldErrors,
  waivedPhotosOf,
} from '@/lib/validations/hajj-registration-rules';

import { hajjApiError } from './hajj-api-responses';
import { honeypotRegistrationNumber, isHoneypotFilled } from './honeypot';
import { notifyHajjRegistration } from './registration-notifications';
import {
  submitHajjRegistration,
  type SubmitHajjRegistrationOutcome,
} from './registration-submit-service';

import type { HajjApiLanguage } from './hajj-api-language';
import type { HajjMailLinks } from './public-links';
import type { PublicHajjApiSeason } from './public-season-gate';
import type { HajjRegistrationInput } from '@/lib/validations/hajj-registration.schema';

// Card #683 (moved out of the public registration route for card #756, unchanged): the short
// public Hajj pre-registration. The caller decides the links of the confirmation mail: the
// public route derives them from the request host, the site API from the client site's URL.

const HTTP_CREATED = 201;

type CreatedOutcome = Extract<SubmitHajjRegistrationOutcome, { kind: 'created' }>;

type DuplicateOutcome = Extract<SubmitHajjRegistrationOutcome, { kind: 'duplicate' }>;

export interface HajjRegistrationRequest {
  gate: PublicHajjApiSeason;
  body: unknown;
  language: HajjApiLanguage;
  /** The host the request came in on, for the log. */
  host: string | null;
  /** The links of the confirmation mail and the dashboard alert for the new registration. */
  linksFor: (registrationId: string) => HajjMailLinks;
}

/** A used passport number is said at its field; who else holds it is never told (card #764). */
async function duplicateResponse(
  passport: DuplicateOutcome['passport'],
  language: HajjApiLanguage,
): Promise<NextResponse> {
  if (!passport) {
    return hajjApiError('DUPLICATE', language);
  }
  const translate = await language.translator();
  return hajjApiError('DUPLICATE', language, {
    message: translate('package.api.duplicatePassportOf', { ...passport }),
    fields: { passport_number: translate('validation.passportUsed') },
  });
}

function failureResponse(
  outcome: Exclude<SubmitHajjRegistrationOutcome, CreatedOutcome>,
  language: HajjApiLanguage,
): Promise<NextResponse> {
  switch (outcome.kind) {
    case 'duplicate':
      return duplicateResponse(outcome.passport, language);
    case 'draft_expired':
      return hajjApiError('DRAFT_EXPIRED', language);
    case 'invalid':
      return hajjApiError('INVALID', language, { fields: outcome.fields });
    case 'not_found':
      return hajjApiError('NOT_FOUND', language);
    default:
      return hajjApiError('INTERNAL', language);
  }
}

async function notifyQuietly(
  request: HajjRegistrationRequest,
  registration: HajjRegistrationInput,
  outcome: CreatedOutcome,
): Promise<void> {
  try {
    await notifyHajjRegistration({
      organization: request.gate.organization,
      season: request.gate.season,
      registrationId: outcome.registrationId,
      registrationNumber: outcome.registrationNumber,
      registration,
      links: request.linksFor(outcome.registrationId),
    });
  } catch (error) {
    console.error('[hajj-registration] notifications failed', error);
  }
}

function documentRulesOf(season: PublicHajjApiSeason['season']) {
  return {
    photoRequirement: documentRequirementOf(season.photo_requirement),
    passportCopyRequirement: documentRequirementOf(season.passport_copy_requirement),
  };
}

function warnAboutWaivedPhotos(
  { gate, host }: HajjRegistrationRequest,
  registration: HajjRegistrationInput,
): void {
  const fields = waivedPhotosOf(registration, documentRulesOf(gate.season));
  if (fields.length) {
    console.warn('[hajj-registration] accepted without a photo that failed to upload', {
      organization: gate.organization.slug,
      season: gate.season.slug,
      fields,
      host,
    });
  }
}

async function register(request: HajjRegistrationRequest): Promise<NextResponse> {
  const { gate, language } = request;
  const translate = await language.translator();
  const validation = (key: string, values?: Record<string, string | number>) =>
    translate(`validation.${key}`, values);
  const parsed = parseHajjRegistration(
    request.body,
    {
      maxPersons: gate.season.max_persons,
      ...documentRulesOf(gate.season),
      features: normalizeHajjFeatures(gate.season.features),
      customQuestions: mergeSeasonContent(gate.season.content).customQuestions,
    },
    validation,
  );
  if (!parsed.success) {
    return hajjApiError('INVALID', language, { fields: toFieldErrors(parsed.issues) });
  }
  const outcome = await submitHajjRegistration({
    season: gate.season,
    registration: parsed.data,
    translate: validation,
  });
  if (outcome.kind !== 'created') {
    return failureResponse(outcome, language);
  }
  warnAboutWaivedPhotos(request, parsed.data);
  await Promise.all([
    linkPotentialQuietly({
      seasonId: gate.season.id,
      body: request.body,
      registrationId: outcome.registrationId,
    }),
    notifyQuietly(request, parsed.data, outcome),
  ]);
  return NextResponse.json(
    { registration_number: outcome.registrationNumber },
    { status: HTTP_CREATED },
  );
}

/**
 * 201 {registration_number} | 409 DUPLICATE | 422 CLOSED | INVALID {fields} | DRAFT_EXPIRED.
 * A filled honeypot gets a fake 201 before the window is checked; nothing is stored or mailed.
 */
export async function answerHajjRegistration(
  request: HajjRegistrationRequest,
): Promise<NextResponse> {
  if (isHoneypotFilled(request.body)) {
    const fake = {
      registration_number: honeypotRegistrationNumber(request.gate.season.expected_start_date),
    };
    return NextResponse.json(fake, { status: HTTP_CREATED });
  }
  if (request.gate.registrationState !== 'open') {
    return hajjApiError('CLOSED', request.language);
  }
  return register(request);
}
