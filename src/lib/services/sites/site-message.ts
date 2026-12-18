import 'server-only';

import { sendSiteFormMessage } from '@/lib/email/site-form-message';
import {
  findOrganizationMailTarget,
  type SiteOrganizationMailTargetRow,
} from '@/lib/repositories/sites/site-organization-repository';

import type { SiteMessageRequest } from '@/lib/validations/sites-v1.schema';

// Card #757: POST /messages emails a form of the client site to the key's organization:
// its contact email, else its general email. No address means the organization has not set
// the site mail up yet.

const FALLBACK_SENDER_NAME = 'Rihlaah';

export type SiteMessageOutcome = 'sent' | 'not_configured' | 'delivery_failed';

function usableAddress(address: string | null): string | null {
  const trimmed = address?.trim();
  return trimmed ? trimmed : null;
}

function recipientOf(organization: SiteOrganizationMailTargetRow | null): string | null {
  return (
    usableAddress(organization?.contact_email ?? null) ?? usableAddress(organization?.email ?? null)
  );
}

export async function sendSiteMessage(input: {
  organizationId: string;
  request: SiteMessageRequest;
}): Promise<SiteMessageOutcome> {
  const organization = await findOrganizationMailTarget(input.organizationId);
  const to = recipientOf(organization);
  if (!organization || !to) {
    return 'not_configured';
  }
  const result = await sendSiteFormMessage({
    to,
    organizationId: input.organizationId,
    organizationName: organization.company_name?.trim() || FALLBACK_SENDER_NAME,
    request: input.request,
  });
  return result.success ? 'sent' : 'delivery_failed';
}
