import 'server-only';

import { HAJJ_DOCUMENTS_BUCKET } from '@/lib/repositories/hajj-registration-repository';
import { uploadDocument } from '@/lib/repositories/secure-document-repository';

import { findOpenPackageRegistration, type HajjPackageScope } from './package-access';
import { packageDocumentPath, packageDocumentReference } from './package-documents';
import { type CheckedUpload, checkPackageUpload } from './package-file-check';
import { accepted, refused } from './package-outcome';
import { ensureUploadDraft } from './package-repository';

import type { HajjPackageOutcome } from './package-outcome';
import type { HajjPackageUpload } from '@/lib/validations/hajj-package-requests.schema';

// Card #768: one file of a customer. Checked first, then stored encrypted through document-upload
// (the single write path of pilgrim-documents) in the registration's own draft folder.

async function storeEncrypted(path: string, upload: CheckedUpload): Promise<boolean> {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const file = new File([upload.bytes], name, { type: upload.mimeType });
  try {
    await uploadDocument({ bucket: HAJJ_DOCUMENTS_BUCKET, path, file });
    return true;
  } catch (error) {
    console.error('[hajj-package] encrypted upload failed', error);
    return false;
  }
}

/** Answers the reference to send along with "save"; never the path or the draft id. */
export async function uploadHajjPackageDocument(
  upload: HajjPackageUpload,
  scope: HajjPackageScope = {},
): Promise<HajjPackageOutcome<{ path: string }>> {
  const current = await findOpenPackageRegistration(upload.token, scope);
  if (!current.ok) {
    return current;
  }
  const checked = await checkPackageUpload(upload.kind, upload.file);
  if (!checked.ok) {
    return checked;
  }
  const { registration, organization_id: organizationId } = current.value;
  const draft = await ensureUploadDraft(registration.id, organizationId);
  if (!draft.ok) {
    return draft;
  }
  const reference = packageDocumentReference({
    personKey: upload.person_key,
    kind: upload.kind,
    extension: checked.value.extension,
    timestamp: Date.now(),
  });
  const isStored = await storeEncrypted(packageDocumentPath(draft.value, reference), checked.value);
  return isStored
    ? accepted({ path: reference })
    : refused({ code: 'INTERNAL', reason: 'uploadFailed' });
}
