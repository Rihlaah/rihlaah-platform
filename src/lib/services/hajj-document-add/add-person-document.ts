import 'server-only';

import { NUSUK_TOO_HEAVY_MESSAGE } from '@/lib/hajj-photo/nusuk-photo-rules';
import { validateNusukUpload } from '@/lib/hajj-photo/validate-nusuk-upload';
import {
  isWithinUploadSize,
  uploadHajjDraftDocument,
} from '@/lib/services/hajj-registration/draft-upload-service';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

import { documentColumnOf, nusukKindOf, type PersonDocumentKind } from './add-document-kinds';
import { setPersonDocument } from './add-document-store';
import { removeUnusedUpload } from './remove-unused-upload';

import type { AddDocumentContext } from './add-document-service';
import type { AddDocumentOutcome } from './add-document-types';
import type { HajjActionPerson } from '@/lib/repositories/hajj-dashboard-action-repository';

// Card #683/#770: the pasfoto or passport copy of one person of the registration.

const NOT_FOUND_MESSAGE = 'Not found';

interface PersonFile {
  kind: PersonDocumentKind;
  /** Null: the main applicant. */
  personId: string | null;
  file: File;
}

function personOf(context: AddDocumentContext, personId: string | null): HajjActionPerson {
  const person = (context.registration.persons ?? []).find((candidate) =>
    personId ? candidate.id === personId : candidate.is_main_applicant,
  );
  if (!person) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  return person;
}

/** The same checks as the public upload route, on the content: never the name or the header. */
async function fileRefusal({ kind, file }: PersonFile): Promise<AddDocumentOutcome | null> {
  const nusukKind = nusukKindOf(kind);
  if (!isWithinUploadSize(nusukKind, file.size)) {
    return { kind: 'invalid_file', message: NUSUK_TOO_HEAVY_MESSAGE };
  }
  const check = validateNusukUpload(nusukKind, new Uint8Array(await file.arrayBuffer()));
  return check.ok ? null : { kind: 'invalid_file', message: check.message };
}

async function setColumn(
  context: AddDocumentContext,
  input: { personId: string; kind: PersonDocumentKind; path: string },
): Promise<AddDocumentOutcome> {
  let stored = false;
  try {
    stored = await setPersonDocument({
      registrationId: context.registrationId,
      organizationId: context.organizationId,
      personId: input.personId,
      column: documentColumnOf(input.kind),
      path: input.path,
    });
  } finally {
    if (!stored) {
      await removeUnusedUpload(input.path);
    }
  }
  if (!stored) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  return { kind: 'added' };
}

export async function addPersonDocument(
  context: AddDocumentContext,
  input: PersonFile,
): Promise<AddDocumentOutcome> {
  const person = personOf(context, input.personId);
  const refusal = await fileRefusal(input);
  if (refusal) {
    return refusal;
  }
  const upload = await uploadHajjDraftDocument({
    draftId: await context.draftId(),
    personKey: person.sort_order ?? 0,
    kind: nusukKindOf(input.kind),
    file: input.file,
  });
  if (upload.ok) {
    return setColumn(context, { personId: person.id, kind: input.kind, path: upload.path });
  }
  return upload.reason === 'invalid_file'
    ? { kind: 'invalid_file', message: upload.message }
    : { kind: 'storage_failed' };
}
