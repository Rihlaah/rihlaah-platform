import { isPackageDocumentReference, packageDocumentPath } from './package-documents';
import { accepted, refused } from './package-outcome';

import type { HajjPackageOutcome } from './package-outcome';
import type { HajjPackageUploadKind } from '@/lib/validations/hajj-package-requests.schema';
import type { HajjPackageSave } from '@/lib/validations/hajj-package-save.schema';

// Card #768: the payload of the submit function: the checked body without the token, with the upload
// references turned into paths of the registration's own draft folder.

const PERSON_DOCUMENTS = [
  ['passport_path', 'passport'],
  ['photo_path', 'pasfoto'],
] as const;

class UnknownReference extends Error {
  constructor(readonly field: string) {
    super('unknown document reference');
  }
}

interface Document {
  key: string;
  kind: HajjPackageUploadKind;
  field: string;
}

/** A copy with the reference of one document turned into its path; a blank one is left out. */
function withPath(source: object, { key, kind, field }: Document, draftId: string | null) {
  const copy: Record<string, unknown> = { ...source };
  const reference = copy[key];
  delete copy[key];
  if (typeof reference !== 'string' || reference === '') {
    return copy;
  }
  if (!draftId || !isPackageDocumentReference(reference, kind)) {
    throw new UnknownReference(field);
  }
  return { ...copy, [key]: packageDocumentPath(draftId, reference) };
}

function withPersonPaths(person: object, prefix: string, draftId: string | null) {
  return PERSON_DOCUMENTS.reduce<object>(
    (result, [key, kind]) => withPath(result, { key, kind, field: `${prefix}.${key}` }, draftId),
    person,
  );
}

function buildPayload(save: HajjPackageSave, draftId: string | null): object {
  const { token: _token, main_applicant, companions, ...rest } = save;
  const confirmation = 'nusuk_confirmation_path';
  return {
    ...withPath(
      rest,
      { key: confirmation, kind: 'nusuk_confirmation', field: confirmation },
      draftId,
    ),
    ...(main_applicant
      ? { main_applicant: withPersonPaths(main_applicant, 'main_applicant', draftId) }
      : {}),
    companions: companions.map((person, index) =>
      withPersonPaths(person, `companions.${index}`, draftId),
    ),
  };
}

export function toSubmitPayload(
  save: HajjPackageSave,
  draftId: string | null,
): HajjPackageOutcome<object> {
  try {
    return accepted(buildPayload(save, draftId));
  } catch (error) {
    if (error instanceof UnknownReference) {
      return refused({ code: 'INVALID', reason: 'documentPath', field: error.field });
    }
    throw error;
  }
}
