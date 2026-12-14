import { NextResponse } from 'next/server';

import { type HajjApiLanguage,hajjApiLanguage } from '@/lib/services/hajj-registration/hajj-api-language';
import {
  hajjApiError,
  hajjInternalError,
  readJsonBody,
  refuseWhenHajjRateLimited,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { honeypotRegistrationNumber, isHoneypotFilled } from '@/lib/services/hajj-registration/honeypot';
import { buildHajjMailLinks } from '@/lib/services/hajj-registration/public-links';
import {
  loadPublishedHajjSeason,
  type PublicHajjApiSeason,
} from '@/lib/services/hajj-registration/public-season-gate';
import { notifyHajjRegistration } from '@/lib/services/hajj-registration/registration-notifications';
import {
  submitHajjRegistration,
  type SubmitHajjRegistrationOutcome,
} from '@/lib/services/hajj-registration/registration-submit-service';
import { parseHajjRegistration, toFieldErrors } from '@/lib/validations/hajj-registration-rules';

import type { HajjRegistrationInput } from '@/lib/validations/hajj-registration.schema';
import type { NextRequest } from 'next/server';

const REGISTRATIONS_PER_WINDOW = 5;
const HTTP_CREATED = 201;

interface RouteContext {
  params: Promise<{ org: string; season: string }>;
}

type CreatedOutcome = Extract<SubmitHajjRegistrationOutcome, { kind: 'created' }>;

function failureResponse(
  outcome: Exclude<SubmitHajjRegistrationOutcome, CreatedOutcome>,
  language: HajjApiLanguage,
): Promise<NextResponse> {
  switch (outcome.kind) {
    case 'duplicate':
      return hajjApiError('DUPLICATE', language);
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

async function notifyQuietly(input: {
  req: NextRequest;
  gate: PublicHajjApiSeason;
  registration: HajjRegistrationInput;
  outcome: CreatedOutcome;
}): Promise<void> {
  try {
    await notifyHajjRegistration({
      organization: input.gate.organization,
      season: input.gate.season,
      registrationId: input.outcome.registrationId,
      registrationNumber: input.outcome.registrationNumber,
      registration: input.registration,
      links: buildHajjMailLinks({
        headers: input.req.headers,
        orgSlug: input.gate.organization.slug,
        seasonSlug: input.gate.season.slug,
        registrationId: input.outcome.registrationId,
      }),
    });
  } catch (error) {
    console.error('[hajj-registration] notifications failed', error);
  }
}

interface RegisterInput {
  req: NextRequest;
  gate: PublicHajjApiSeason;
  body: unknown;
  language: HajjApiLanguage;
}

async function register({ req, gate, body, language }: RegisterInput): Promise<NextResponse> {
  const translate = await language.translator();
  const validation = (key: string, values?: Record<string, string | number>) =>
    translate(`validation.${key}`, values);
  const parsed = parseHajjRegistration(
    body,
    {
      maxPersons: gate.season.max_persons,
      passportCopyRequirement: gate.season.passport_copy_requirement,
      photoRequirement: gate.season.photo_requirement,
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
  await notifyQuietly({ req, gate, registration: parsed.data, outcome });
  return NextResponse.json(
    { registration_number: outcome.registrationNumber },
    { status: HTTP_CREATED },
  );
}

// Card #683: the short public Hajj pre-registration (guide step 1). 201 {registration_number} |
// 409 {code:'DUPLICATE'} | 422 {code:'CLOSED'|'INVALID'|'DRAFT_EXPIRED', fields?}.
export async function POST(req: NextRequest, { params }: RouteContext) {
  const { org, season } = await params;
  const language = hajjApiLanguage(req, org);
  try {
    const rateLimited = await refuseWhenHajjRateLimited(req, language, {
      bucket: 'hajj-registrations',
      limit: REGISTRATIONS_PER_WINDOW,
    });
    if (rateLimited) {
      return rateLimited;
    }
    const gate = await loadPublishedHajjSeason(org, season);
    if (!gate) {
      return hajjApiError('NOT_FOUND', language);
    }
    const body = await readJsonBody(req);
    if (isHoneypotFilled(body)) {
      const fake = { registration_number: honeypotRegistrationNumber(gate.season.expected_start_date) };
      return NextResponse.json(fake, { status: HTTP_CREATED });
    }
    if (gate.registrationState !== 'open') {
      return hajjApiError('CLOSED', language);
    }
    return await register({ req, gate, body, language });
  } catch (error) {
    return hajjInternalError('create registration', error, language);
  }
}
