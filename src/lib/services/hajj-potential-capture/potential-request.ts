import 'server-only';

import { NextResponse } from 'next/server';

import {
  eraseHajjPotential,
  type HajjPotentialDocuments,
  hajjPotentialExists,
  type HajjPotentialKey,
  saveHajjPotential,
} from '@/lib/repositories/hajj-potential-capture-repository';
import { isOwnDraftDocumentPath } from '@/lib/services/hajj-registration/draft-paths';
import { isUsableHajjDraft } from '@/lib/services/hajj-registration/draft-service';
import { hashDraftToken } from '@/lib/services/hajj-registration/draft-token';
import {
  hajjApiError,
  hajjInvalidRequestError,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { isHoneypotFilled } from '@/lib/services/hajj-registration/honeypot';
import {
  hajjPotentialRequestSchema,
  type HajjPotentialSave,
} from '@/lib/validations/hajj-potential-capture.schema';

import { hasFilledInField, hasPotentialContent } from './potential-content';

import type { HajjApiLanguage } from '@/lib/services/hajj-registration/hajj-api-language';
import type { PublicHajjApiSeason } from '@/lib/services/hajj-registration/public-season-gate';

// Card #860: saves or erases what a visitor typed in the Hajj form before sending it. Shared by the
// public route and the site API. Every accepted request gets the same 204 without a body: an
// answer never says what is stored, or whether anything is.

const HTTP_NO_CONTENT = 204;

export interface HajjPotentialRequest {
  gate: PublicHajjApiSeason;
  body: unknown;
  language: HajjApiLanguage;
  /** Counts a new entry; the refusal when this visitor made too many. */
  refuseNewEntry: () => Promise<NextResponse | null>;
}

function done(): NextResponse {
  return new NextResponse(null, { status: HTTP_NO_CONTENT });
}

function areOwnPhotos({ photo_path, passport_path }: HajjPotentialSave, draftId: string): boolean {
  return (
    (!photo_path || isOwnDraftDocumentPath(photo_path, draftId, 'pasfoto')) &&
    (!passport_path || isOwnDraftDocumentPath(passport_path, draftId, 'passport'))
  );
}

/** The photos, only from an upload draft this visitor holds; else null (stored photos stay). */
async function verifiedDocuments(
  save: HajjPotentialSave,
  seasonId: string,
): Promise<HajjPotentialDocuments | null> {
  const { draft_id: draftId, draft_token: token, photo_path = null, passport_path = null } = save;
  const hasPhotos = !!(photo_path || passport_path);
  if (!hasPhotos || !draftId || !token || !areOwnPhotos(save, draftId)) {
    return null;
  }
  const isUsable = await isUsableHajjDraft({ seasonId, draftId, token });
  return isUsable ? { draft_id: draftId, photo_path, passport_path } : null;
}

interface Entry {
  key: HajjPotentialKey;
  save: HajjPotentialSave;
  documents: HajjPotentialDocuments | null;
}

async function storeEntry({ key, save, documents }: Entry) {
  const input = { ...key, revision: save.revision, typed: save.fields };
  const result = await saveHajjPotential({ ...input, documents });
  // The draft was used or purged in the meantime: the typed data still counts.
  return result === 'invalid_documents' && documents
    ? saveHajjPotential({ ...input, documents: null })
    : result;
}

async function saveEntry(
  { gate, language, refuseNewEntry }: HajjPotentialRequest,
  key: HajjPotentialKey,
  save: HajjPotentialSave,
): Promise<NextResponse> {
  const documents = await verifiedDocuments(save, gate.season.id);
  if (!(await hajjPotentialExists(key))) {
    if (!documents && !hasFilledInField(save.fields)) {
      return done();
    }
    const refusal = await refuseNewEntry();
    if (refusal) {
      return refusal;
    }
  }
  const result = await storeEntry({ key, save, documents });
  return result === 'season_not_found' ? hajjApiError('NOT_FOUND', language) : done();
}

/**
 * 204 for saved, outdated, already sent, erased and a filled honeypot | 400 INVALID |
 * 404 NOT_FOUND | 422 CLOSED | 429. Erasing also works after the registration closed.
 */
export async function answerHajjPotential(request: HajjPotentialRequest): Promise<NextResponse> {
  if (isHoneypotFilled(request.body)) {
    return done();
  }
  const parsed = hajjPotentialRequestSchema.safeParse(request.body);
  if (!parsed.success) {
    return hajjInvalidRequestError(request.language);
  }
  const { data } = parsed;
  const key = { seasonId: request.gate.season.id, tokenHash: hashDraftToken(data.token) };
  if ('erase' in data || !hasPotentialContent(data)) {
    await eraseHajjPotential(key);
    return done();
  }
  if (request.gate.registrationState !== 'open') {
    return hajjApiError('CLOSED', request.language);
  }
  return saveEntry(request, key, data);
}
