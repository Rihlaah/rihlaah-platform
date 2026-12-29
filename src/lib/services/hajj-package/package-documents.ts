import { hajjDraftFolder } from '@/lib/services/hajj-registration/draft-paths';
import {
  HAJJ_PERSON_KEY_PATTERN,
  type HajjPackageUploadKind,
} from '@/lib/validations/hajj-package-requests.schema';

// Card #768: a file of the package page is named towards the outside by a reference relative to the
// registration's draft folder: "<person key>/<kind>_<time>.<extension>". The folder itself, with the
// draft id, is added here on the server and never sent out.

const EXTENSIONS: Record<HajjPackageUploadKind, string> = {
  passport: 'jpg',
  pasfoto: 'png',
  nusuk_confirmation: 'pdf|jpg|png',
};
const REFERENCE_PARTS = 2;

export function packageDocumentReference(input: {
  personKey: string;
  kind: HajjPackageUploadKind;
  extension: string;
  timestamp: number;
}): string {
  return `${input.personKey}/${input.kind}_${input.timestamp}.${input.extension}`;
}

/** True only for a reference this flow hands out for that kind of file. */
export function isPackageDocumentReference(
  reference: string,
  kind: HajjPackageUploadKind,
): boolean {
  const parts = reference.split('/');
  if (parts.length !== REFERENCE_PARTS || !HAJJ_PERSON_KEY_PATTERN.test(parts[0])) {
    return false;
  }
  return new RegExp(`^${kind}_\\d{1,16}\\.(?:${EXTENSIONS[kind]})$`).test(parts[1]);
}

export function packageDocumentPath(draftId: string, reference: string): string {
  return `${hajjDraftFolder(draftId)}/${reference}`;
}
