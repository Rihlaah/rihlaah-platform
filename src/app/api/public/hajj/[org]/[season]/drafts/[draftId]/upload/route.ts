import { NextResponse } from 'next/server';

import { z } from 'zod';

import { translateNusukMessage } from '@/lib/hajj-photo/nusuk-messages';
import { validateBody } from '@/lib/helpers/api-validation';
import { isUsableHajjDraft } from '@/lib/services/hajj-registration/draft-service';
import { uploadHajjDraftDocument } from '@/lib/services/hajj-registration/draft-upload-service';
import {
  type HajjApiLanguage,
  hajjApiLanguage,
} from '@/lib/services/hajj-registration/hajj-api-language';
import {
  hajjApiError,
  hajjInternalError,
  hajjUploadFailedError,
  refuseWhenHajjRateLimited,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import {
  loadPublishedHajjSeason,
  type PublicHajjApiSeason,
} from '@/lib/services/hajj-registration/public-season-gate';
import { HAJJ_MAIN_BOOKER_PERSON_KEY } from '@/lib/validations/hajj-registration.schema';

import type { NextRequest } from 'next/server';

const UPLOADS_PER_WINDOW = 60;
const DRAFT_TOKEN_HEADER = 'x-draft-token';

interface RouteContext {
  params: Promise<{ org: string; season: string; draftId: string }>;
}

// The public flow takes only the main booker's own documents (person_key 0); the files of
// co-travellers are made with the photo tool and never uploaded here.
const uploadSchema = z.object({
  draftId: z.string().uuid(),
  token: z.string().regex(/^[0-9a-f]{48}$/),
  kind: z.enum(['passport', 'pasfoto']),
  personKey: z.literal(String(HAJJ_MAIN_BOOKER_PERSON_KEY)),
  file: z.instanceof(File),
});

type UploadInput = z.infer<typeof uploadSchema>;

async function readFormData(req: NextRequest): Promise<FormData | null> {
  try {
    return await req.formData();
  } catch {
    return null;
  }
}

function requirementOf(gate: PublicHajjApiSeason, kind: UploadInput['kind']) {
  return kind === 'passport' ? gate.season.passport_copy_requirement : gate.season.photo_requirement;
}

async function parseUpload(req: NextRequest, draftId: string): Promise<UploadInput | null> {
  const formData = await readFormData(req);
  if (!formData) {
    return null;
  }
  const validation = validateBody(uploadSchema, {
    draftId,
    token: req.headers.get(DRAFT_TOKEN_HEADER) ?? '',
    kind: formData.get('kind'),
    personKey: formData.get('person_key'),
    file: formData.get('file'),
  });
  return validation.success ? validation.data : null;
}

async function storeUpload(
  gate: PublicHajjApiSeason,
  input: UploadInput,
  language: HajjApiLanguage,
): Promise<NextResponse> {
  if (requirementOf(gate, input.kind) === 'hidden') {
    return hajjApiError('INVALID', language);
  }
  const usable = await isUsableHajjDraft({ seasonId: gate.season.id, draftId: input.draftId, token: input.token });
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
    });
  }
  return hajjUploadFailedError(language);
}

// Card #683: one Nusuk-ready photo of the main booker into the caller's own draft (header
// x-draft-token).
export async function POST(req: NextRequest, { params }: RouteContext) {
  const { org, season, draftId } = await params;
  const language = hajjApiLanguage(req, org);
  try {
    const rateLimited = await refuseWhenHajjRateLimited(req, language, {
      bucket: 'hajj-upload',
      limit: UPLOADS_PER_WINDOW,
    });
    if (rateLimited) {
      return rateLimited;
    }
    const gate = await loadPublishedHajjSeason(org, season);
    if (!gate) {
      return hajjApiError('NOT_FOUND', language);
    }
    if (gate.registrationState !== 'open') {
      return hajjApiError('CLOSED', language);
    }
    const input = await parseUpload(req, draftId);
    return input ? await storeUpload(gate, input, language) : hajjApiError('INVALID', language);
  } catch (error) {
    return hajjInternalError('draft upload', error, language);
  }
}
