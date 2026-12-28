import 'server-only';

import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import {
  openHajjOrganizerSession,
  readHajjRegistration,
} from '@/lib/services/hajj-registration-actions/open-registration';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

import { consumeAddDocumentBudget } from './add-document-budget';
import { parseAddDocumentForm } from './add-document-form';
import { type AddDocumentTarget, ensureRegistrationDraft } from './add-document-store';
import { addNusukConfirmation } from './add-nusuk-confirmation';
import { addPersonDocument } from './add-person-document';

import type { AddDocumentForm, AddDocumentOutcome, AddDocumentRequest } from './add-document-types';
import type { HajjActionRegistration } from '@/lib/repositories/hajj-dashboard-action-repository';

// Card #683/#770, "Document toevoegen": until the conversion the organiser adds or replaces the
// pasfoto and passport copy of every person, and the Nusuk confirmation. A replaced file is not
// removed. Order: who (401/403, module off), budget (429), may this caller see the registration
// (404), is it still open (409), what (422), is the file acceptable (422), store it in the
// registration's own draft, set the column.

const NOT_FOUND_MESSAGE = 'Not found';

export interface AddDocumentContext extends AddDocumentTarget {
  registration: HajjActionRegistration;
  /** The registration's own draft folder, made on first use. */
  draftId: () => Promise<string>;
}

function draftOf(target: AddDocumentTarget) {
  return async (): Promise<string> => {
    const draftId = await ensureRegistrationDraft(target.registrationId, target.organizationId);
    if (!draftId) {
      throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
    }
    return draftId;
  };
}

function store(context: AddDocumentContext, form: AddDocumentForm): Promise<AddDocumentOutcome> {
  if (form.kind === 'nusuk_confirmation') {
    return addNusukConfirmation(context, form.file);
  }
  return addPersonDocument(context, { kind: form.kind, personId: form.personId, file: form.file });
}

export async function addHajjRegistrationDocument(
  request: AddDocumentRequest,
): Promise<AddDocumentOutcome> {
  const session = await openHajjOrganizerSession(request);
  const budget = await consumeAddDocumentBudget(session.userId);
  if (!budget.allowed) {
    return { kind: 'rate_limited', retryAfterSeconds: budget.retryAfterSeconds };
  }
  const registration = await readHajjRegistration(session, request.registrationId);
  if (registration.status === 'converted') {
    throw new HajjRegistrationActionError('REGISTRATION_CONVERTED');
  }
  const form = parseAddDocumentForm(await request.readForm());
  if (!form) {
    return { kind: 'invalid_request' };
  }
  const target = { registrationId: registration.id, organizationId: session.organizationId };
  return store({ ...target, registration, draftId: draftOf(target) }, form);
}
