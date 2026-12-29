import 'server-only';

import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';

import { setNusukConfirmation } from './add-document-store';
import { confirmationTypeOf, storeNusukConfirmation } from './nusuk-confirmation-upload';
import { removeUnusedUpload } from './remove-unused-upload';

import type { AddDocumentContext } from './add-document-service';
import type { AddDocumentOutcome } from './add-document-types';

// Card #770: the Nusuk confirmation of the registration.

const INVALID_CONFIRMATION_MESSAGE =
  'Voeg de Nusuk-bevestiging toe als PDF, JPG of PNG van maximaal 4 MB.';

async function setPath(context: AddDocumentContext, path: string): Promise<AddDocumentOutcome> {
  let stored = false;
  try {
    stored = await setNusukConfirmation({
      registrationId: context.registrationId,
      organizationId: context.organizationId,
      path,
    });
  } finally {
    if (!stored) {
      await removeUnusedUpload(path);
    }
  }
  if (!stored) {
    throw new HajjRegistrationActionError('REGISTRATION_CONVERTED');
  }
  return { kind: 'added' };
}

export async function addNusukConfirmation(
  context: AddDocumentContext,
  file: File,
): Promise<AddDocumentOutcome> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = confirmationTypeOf(bytes);
  if (!type) {
    return { kind: 'invalid_file', message: INVALID_CONFIRMATION_MESSAGE };
  }
  const path = await storeNusukConfirmation({ draftId: await context.draftId(), type, bytes });
  return path ? setPath(context, path) : { kind: 'storage_failed' };
}
