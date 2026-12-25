import { Resend } from 'resend';

import { resend, withLoadTestSuppression } from './client';
import { getOrganizationSender, type OrganizationSender } from './organization-sender';
import { fromHeaderOf } from './sender-name';

type SendPayload = Parameters<Resend['emails']['send']>[0];
type SendResult = Awaited<ReturnType<Resend['emails']['send']>>;

/** The display name of a `Name <address>` header; the whole text when there is no address part. */
export function displayNameOf(from: string): string {
  const match = from.match(/^\s*"?([^"<]*?)"?\s*<[^>]*>\s*$/);
  return (match?.[1] ?? from).trim();
}

function ownFromHeader(from: string, sender: OrganizationSender): string {
  return fromHeaderOf(sender.fromName ?? displayNameOf(from), sender.fromAddress);
}

/**
 * Sends a mail on behalf of an organisation. With its own sender (set in rihlaah-admin) the mail goes through
 * the organisation's Resend account from its own address; otherwise through Rihlaah's, as before.
 * A failing own key is an error of that organisation's mail, not a reason to fall back to Rihlaah.
 */
export async function sendEmail(
  organizationId: string | null | undefined,
  payload: SendPayload,
): Promise<SendResult> {
  const sender = organizationId ? await getOrganizationSender(organizationId) : null;
  if (!sender) {
    return resend.emails.send(payload);
  }
  const emails = withLoadTestSuppression(new Resend(sender.apiKey).emails);
  return emails.send({ ...payload, from: ownFromHeader(payload.from ?? '', sender) });
}
