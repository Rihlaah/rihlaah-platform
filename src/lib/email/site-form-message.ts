import 'server-only';

import { SiteFormMessageEmail, siteFormMessageSubject } from '@/emails/SiteFormMessageEmail';

import { logEmailToDB, resend } from './client';

import type { SiteMessageRequest } from '@/lib/validations/sites-v1.schema';

// Card #757: the mail of a client site's form to its organization. Load-test recipients are
// suppressed by the shared Resend client; a sent mail is logged in mail_logs. Nothing a visitor
// typed is ever logged: failures log the provider's error only.

const SENDER_ADDRESS = 'bookings@mail.rihlaah.com';
const MAIL_CATEGORY = 'site_form_message';
const MAIL_LOCALE = 'nl';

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
    style: style && { name: style.name, logoUrl: style.logo_url, colors: style.colors },
  };
}

export async function sendSiteFormMessage(
  input: SiteFormMessageMailInput,
): Promise<SiteFormMessageMailResult> {
  const siteName = input.request.style?.name ?? input.organizationName;
  const subject = siteFormMessageSubject({ formTitle: input.request.form_title, siteName });
  try {
    const result = await resend.emails.send({
      from: `${siteName} <${SENDER_ADDRESS}>`,
      to: [input.to],
      replyTo: input.request.reply_to,
      subject,
      react: SiteFormMessageEmail(toEmailProps(input)),
    });
    if (result.error) {
      console.error('[site-form-message] refused by the mail provider', result.error.name);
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
    );
    return { success: false };
  }
}
