'use server';

import { localizePilgrimActionResult } from '@/lib/i18n/server/pilgrim-action-messages';
import { fetchAppStatuses } from '@/lib/repositories/app-access-repository';
import { updatePilgrimDocumentStatus as updateDocStatus } from '@/lib/services/pilgrim/document-status-service';
import { makePilgrimIndependent as makeIndependent } from '@/lib/services/pilgrim/make-independent-service';
import { resendPassportUpdateLinkForOrganizer as resendPassportLink } from '@/lib/services/pilgrim/passport-update-resend-service';
import {
  assertPilgrimAccess,
  fetchPilgrimOrganizationId,
} from '@/lib/services/pilgrim/pilgrim-organization-guard';
import { updatePilgrimUserStatus as updateStatus } from '@/lib/services/pilgrim/update-status-service';

export async function makePilgrimIndependent(
  pilgrimId: string,
  input: { email: string; mobile: string; countryCode: string },
) {
  return localizePilgrimActionResult(await makeIndependent(pilgrimId, input));
}

export async function resendPassportUpdateLink(pilgrimId: string) {
  return localizePilgrimActionResult(await resendPassportLink(pilgrimId));
}

/** App access per trip of one pilgrim (cards #826 and #827). */
export async function getPilgrimAppStatuses(pilgrimId: string) {
  await assertPilgrimAccess(pilgrimId);
  const organizationId = await fetchPilgrimOrganizationId(pilgrimId);
  return organizationId ? fetchAppStatuses(organizationId, { pilgrimId }) : [];
}

export async function updatePilgrimUserStatus(
  userId: string,
  status: 'active' | 'inactive' | 'pending',
) {
  return localizePilgrimActionResult(await updateStatus(userId, status));
}

export async function updatePilgrimDocumentStatus(
  pilgrimId: string,
  status: 'Complete' | 'Incomplete',
) {
  return localizePilgrimActionResult(await updateDocStatus(pilgrimId, status));
}
