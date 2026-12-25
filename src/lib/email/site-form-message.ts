import 'server-only';

import { SiteFormMessageEmail, siteFormMessageSubject } from '@/emails/SiteFormMessageEmail';

import { logEmailToDB } from './client';
import { rihlaahSenderAddress } from './rihlaah-sender';
import { sendEmail } from './send-email';
import {
  attachmentLogSummary,
  attachmentNameOf,
  resendAttachmentsOf,
} from './site-form-attachment';

import type { SiteMessageRequest } from '@/lib/validations/sites-v1.schema';

// Card #757: the mail of a client site's form to its organization. Load-test recipients are
// suppressed by the shared Resend client; a sent mail is logged in mail_logs. Nothing a visitor
// typed is ever logged: failures log the provider's error only.

const MAIL_CATEGORY = 'site_form_message';
const MAIL_LOCALE = 'nl';
const FALLBACK_SENDER_NAME = 'Rihlaah';
const MAX_SENDER_NAME_LENGTH = 80;
const LAST_CONTROL_CODE = 0x1f;
const DELETE_CODE = 0x7f;
const HEADER_BREAKING_CHARACTERS = new Set(['<', '>', '"', '\\']);

const isHeaderSafe = (character: string): boolean => {
  const code = character.charCodeAt(0);
  return (
    code > LAST_CONTROL_CODE && code !== DELETE_CODE && !HEADER_BREAKING_CHARACTERS.has(character)
  );
};

/** A display name that cannot break or spoof a From header: no control characters or `<>"\\`. */
export function senderDisplayName(name: string): string {
  const cleaned = Array.from(name)
    .map((character) => (isHeaderSafe(character) ? character : ' '))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SENDER_NAME_LENGTH)
    .trim();
  return cleaned || FALLBACK_SENDER_NAME;
}

const singleLine = (text: string): string => text.replace(/\s*[\r\n]+\s*/g, ' ');

export interface SiteFormMessageMailInput {
  to: string;
  organizationId: string;
  organizationName: string;
  request: SiteMessageRequest;
}

export interface SiteFormMessageMailResult {
  success: boolean;
}

function toEmailProps(input: SiteFormMessageMailInput) {
  const { request } = input;
  const { style } = request;
  return {
    formTitle: request.form_title,
    fields: request.fields,
    organizationName: input.organizationName,
    sentAt: new Date(),
    visitorName: request.visitor_name,
    replyTo: request.reply_to,
    pageUrl: request.page_url,
    attachmentName: attachmentNameOf(request.attachments),
    style: style && { name: style.name, logoUrl: style.logo_url, colors: style.colors },
  };
}

export async function sendSiteFormMessage(
  input: SiteFormMessageMailInput,
): Promise<SiteFormMessageMailResult> {
  const siteName = senderDisplayName(input.request.style?.name ?? input.organizationName);
  const subject = singleLine(
    siteFormMessageSubject({ formTitle: input.request.form_title, siteName }),
  );
  try {
    const result = await sendEmail(input.organizationId, {
      from: `"${siteName}" <${rihlaahSenderAddress()}>`,
      to: [input.to],
      replyTo: input.request.reply_to,
      subject,
      attachments: resendAttachmentsOf(input.request.attachments),
      react: SiteFormMessageEmail(toEmailProps(input)),
    });
    if (result.error) {
      console.error(
        '[site-form-message] refused by the mail provider',
        result.error.name,
        attachmentLogSummary(input.request.attachments),
      );
      return { success: false };
    }
    await logEmailToDB({
      email: input.to,
      subject,
      category: MAIL_CATEGORY,
      organizationId: input.organizationId,
      locale: MAIL_LOCALE,
    });
    return { success: true };
  } catch (error) {
    console.error(
      '[site-form-message] sending failed',
      error instanceof Error ? error.name : 'unknown',
      attachmentLogSummary(input.request.attachments),
    );
    return { success: false };
  }
}
