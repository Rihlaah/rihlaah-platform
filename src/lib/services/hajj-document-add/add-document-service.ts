import 'server-only';

import { NUSUK_TOO_HEAVY_MESSAGE } from '@/lib/hajj-photo/nusuk-photo-rules';
import { validateNusukUpload } from '@/lib/hajj-photo/validate-nusuk-upload';
import { removeHajjDraftFiles } from '@/lib/repositories/hajj-registration-repository';
import { getHajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-service';
import {
  isWithinUploadSize,
  uploadHajjDraftDocument,
} from '@/lib/services/hajj-registration/draft-upload-service';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';
import { HAJJ_MAIN_BOOKER_PERSON_KEY } from '@/lib/validations/hajj-registration.schema';

import { consumeAddDocumentBudget } from './add-document-budget';
import { parseAddDocumentForm } from './add-document-form';
import { documentColumnOf, nusukKindOf } from './add-document-kinds';
import {
  claimMainBookerDocument,
  ensureRegistrationDraft,
  readMainBookerDocumentPath,
} from './add-document-store';

import type { AddDocumentTarget } from './add-document-store';
import type { AddDocumentForm, AddDocumentOutcome, AddDocumentRequest } from './add-document-types';
import type { HajjMainBookerDocuments } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Card #683, "Document toevoegen" (plan v3, D4): the organiser ADDS a missing pasfoto or passport
// copy of the main booker; an existing file is never replaced or removed. Order: who (401/403),
// budget (429), may this caller see the registration (404), what (422), may it be added (422/409),
// is the file a Nusuk file (422), store it in the registration's own draft, claim the empty column.

const NOT_FOUND_MESSAGE = 'Not found';

async function findMainBookerDocuments(
  request: AddDocumentRequest,
  organizationId: string,
): Promise<HajjMainBookerDocuments> {
  const detail = await getHajjRegistrationDetail({
    authHeader: request.authHeader,
    organizationId,
    registrationId: request.registrationId,
  });
  if (!detail.mainBooker) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  return detail.mainBooker.documents;
}

function refusalFor(documents: HajjMainBookerDocuments, form: AddDocumentForm) {
  const state = documents[form.kind];
  if (state === 'not_requested') {
    return { kind: 'not_requested' } as const;
  }
  return state === 'present' ? ({ kind: 'already_present' } as const) : null;
}

/** The same checks as the public upload route, on the content: never the name or the header. */
async function fileRefusal(form: AddDocumentForm): Promise<AddDocumentOutcome | null> {
  const nusukKind = nusukKindOf(form.kind);
  if (!isWithinUploadSize(nusukKind, form.file.size)) {
    return { kind: 'invalid_file', message: NUSUK_TOO_HEAVY_MESSAGE };
  }
  const check = validateNusukUpload(nusukKind, new Uint8Array(await form.file.arrayBuffer()));
  return check.ok ? null : { kind: 'invalid_file', message: check.message };
}

// Two uploads in the same millisecond share a path: never remove what the winner points at. When
// the current value cannot be read, keep the object (an orphan is better than a lost document).
async function removeUnclaimedUpload(
  target: AddDocumentTarget,
  form: AddDocumentForm,
  path: string,
): Promise<void> {
  try {
    const current = await readMainBookerDocumentPath({
      ...target,
      column: documentColumnOf(form.kind),
    });
    if (current !== path) {
      await removeHajjDraftFiles([path]);
    }
  } catch {
    console.error('[hajj-add-document] could not check an unclaimed upload; it is kept');
  }
}

async function claimOrRemove(
  target: AddDocumentTarget,
  form: AddDocumentForm,
  path: string,
): Promise<AddDocumentOutcome> {
  const column = documentColumnOf(form.kind);
  let claimed: boolean;
  try {
    claimed = await claimMainBookerDocument({ ...target, column, path });
  } catch (error) {
    await removeUnclaimedUpload(target, form, path);
    throw error;
  }
  if (claimed) {
    return { kind: 'added' };
  }
  await removeUnclaimedUpload(target, form, path);
  return { kind: 'lost_race' };
}

async function storeAndClaim(
  target: AddDocumentTarget,
  form: AddDocumentForm,
): Promise<AddDocumentOutcome> {
  const draftId = await ensureRegistrationDraft(target.registrationId, target.organizationId);
  if (!draftId) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  const upload = await uploadHajjDraftDocument({
    draftId,
    personKey: HAJJ_MAIN_BOOKER_PERSON_KEY,
    kind: nusukKindOf(form.kind),
    file: form.file,
  });
  if (upload.ok) {
    return claimOrRemove(target, form, upload.path);
  }
  return upload.reason === 'invalid_file'
    ? { kind: 'invalid_file', message: upload.message }
    : { kind: 'storage_failed' };
}

export async function addHajjRegistrationDocument(
  request: AddDocumentRequest,
): Promise<AddDocumentOutcome> {
  const organizer = await authenticateOrganizer(request.authHeader, request.organizationId);
  const budget = await consumeAddDocumentBudget(organizer.userId);
  if (!budget.allowed) {
    return { kind: 'rate_limited', retryAfterSeconds: budget.retryAfterSeconds };
  }
  const documents = await findMainBookerDocuments(request, organizer.organizationId);
  const form = parseAddDocumentForm(await request.readForm());
  if (!form) {
    return { kind: 'invalid_request' };
  }
  const refusal = refusalFor(documents, form) ?? (await fileRefusal(form));
  if (refusal) {
    return refusal;
  }
  const target = {
    registrationId: request.registrationId,
    organizationId: organizer.organizationId,
  };
  return storeAndClaim(target, form);
}
