import 'server-only';

import { NextResponse } from 'next/server';

import { z } from 'zod';

import { translateNusukMessage } from '@/lib/hajj-photo/nusuk-messages';
import { validateBody } from '@/lib/helpers/api-validation';
import { HAJJ_MAIN_BOOKER_PERSON_KEY } from '@/lib/validations/hajj-registration.schema';

import { isUsableHajjDraft } from './draft-service';
import { uploadHajjDraftDocument } from './draft-upload-service';
import { hajjApiError, hajjUploadFailedError } from './hajj-api-responses';

import type { HajjApiLanguage } from './hajj-api-language';
import type { PublicHajjApiSeason } from './public-season-gate';
import type { NextRequest } from 'next/server';

// Card #683 (moved out of the public upload route for card #756, unchanged): one Nusuk-ready
// photo of the main booker into the caller's own draft. The public route and the site API
// both answer through these two steps.

export const DRAFT_TOKEN_HEADER = 'x-draft-token';
export const DRAFT_TOKEN_FIELD = 'draft_token';

// The public flow takes only the main booker's own documents (person_key 0); the files of
// co-travellers are made with the photo tool and never uploaded here.
const uploadSchema = z.object({
  draftId: z.string().uuid(),
  token: z.string().regex(/^[0-9a-f]{48}$/),
  kind: z.enum(['passport', 'pasfoto']),
  personKey: z.literal(String(HAJJ_MAIN_BOOKER_PERSON_KEY)),
  file: z.instanceof(File),
});

export type HajjDraftUploadInput = z.infer<typeof uploadSchema>;

async function readFormData(req: NextRequest): Promise<FormData | null> {
  try {
    return await req.formData();
  } catch {
    return null;
  }
}

function requirementOf(gate: PublicHajjApiSeason, kind: HajjDraftUploadInput['kind']) {
  return kind === 'passport'
    ? gate.season.passport_copy_requirement
    : gate.season.photo_requirement;
}

// The form field comes first: a proxy in front of a client site can drop the header.
function draftTokenOf(req: NextRequest, formData: FormData, gate: PublicHajjApiSeason): unknown {
  const token = formData.get(DRAFT_TOKEN_FIELD) || req.headers.get(DRAFT_TOKEN_HEADER);
  if (!token) {
    console.warn('[hajj-draft-upload] no draft token in the form or the header', {
      organization: gate.organization.slug,
      season: gate.season.slug,
      host: req.headers.get('x-forwarded-host') ?? req.headers.get('host'),
    });
  }
  return token ?? '';
}

/** The multipart upload and its draft token, or null when anything is missing or malformed. */
export async function parseHajjDraftUpload(
  req: NextRequest,
  draftId: string,
  gate: PublicHajjApiSeason,
): Promise<HajjDraftUploadInput | null> {
  const formData = await readFormData(req);
  if (!formData) {
    return null;
  }
  const validation = validateBody(uploadSchema, {
    draftId,
    token: draftTokenOf(req, formData, gate),
    kind: formData.get('kind'),
    personKey: formData.get('person_key'),
    file: formData.get('file'),
  });
  return validation.success ? validation.data : null;
}

/** Checks the requirement and the draft of this season, then stores the photo: 200 {path}. */
export async function storeHajjDraftUpload(
  gate: PublicHajjApiSeason,
  input: HajjDraftUploadInput,
  language: HajjApiLanguage,
): Promise<NextResponse> {
  if (requirementOf(gate, input.kind) === 'hidden') {
    return hajjApiError('INVALID', language);
  }
  const usable = await isUsableHajjDraft({
    seasonId: gate.season.id,
    draftId: input.draftId,
    token: input.token,
  });
  if (!usable) {
    return hajjApiError('DRAFT_EXPIRED', language);
  }
  const result = await uploadHajjDraftDocument({
    draftId: input.draftId,
    personKey: HAJJ_MAIN_BOOKER_PERSON_KEY,
    kind: input.kind,
    file: input.file,
  });
  if (result.ok) {
    return NextResponse.json({ path: result.path });
  }
  if (result.reason === 'invalid_file') {
    const translate = await language.translator();
    return hajjApiError('INVALID', language, {
      message: translateNusukMessage(result.message, translate),
      reason: 'invalid_file',
    });
  }
  return hajjUploadFailedError(language);
}
