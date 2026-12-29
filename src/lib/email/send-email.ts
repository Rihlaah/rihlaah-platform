import { Resend } from 'resend';

import { resend, withLoadTestSuppression } from './client';
import { tagMailCategory } from './loadtest-capture';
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

function tagged(payload: SendPayload, category: string | undefined): SendPayload {
  if (category) {
    tagMailCategory(payload, category);
  }
  return payload;
}

/**
 * Sends a mail on behalf of an organisation. With its own sender (set in rihlaah-admin) the mail goes through
 * the organisation's Resend account from its own address; otherwise through Rihlaah's, as before.
 * A failing own key is an error of that organisation's mail, not a reason to fall back to Rihlaah.
 * `category` is the mail_logs category; only a kept load-test mail uses it.
 */
export async function sendEmail(
  organizationId: string | null | undefined,
  payload: SendPayload,
  category?: string,
): Promise<SendResult> {
  const sender = organizationId ? await getOrganizationSender(organizationId) : null;
  if (!sender) {
    return resend.emails.send(tagged(payload, category));
  }
  const emails = withLoadTestSuppression(new Resend(sender.apiKey).emails);
  const own = { ...payload, from: ownFromHeader(payload.from ?? '', sender) };
  return emails.send(tagged(own, category));
}
