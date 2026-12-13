'use server';

import { formatCalendarDate, formatCurrency } from '@/lib/i18n/format';
import { resolveRecipientLocale } from '@/lib/repositories/locale/recipient-locale-repository';
import { PaymentReminderEmail, paymentReminderSubject } from '@/emails/PaymentReminderEmail';

import { logEmailToDB, resend } from './client';
import { type EmailLanguage, emailLanguageFor } from './email-language';
import { localizePaymentDeadline } from './payment-deadline';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedPaymentReminderParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  startDate: string;
  startDateIso?: string;
  outstandingBalance: string;
  /** Card #703: the raw amount, so other languages can format it themselves. */
  outstandingAmount?: number;
  paymentLink?: string;
  deadline?: string;
  branding: EmailBranding;
  organizationId?: string | null;
}

type LocalizedFacts = Pick<
  SendBrandedPaymentReminderParams,
  'startDate' | 'outstandingBalance' | 'deadline'
>;

const ISO_DATE_LENGTH = 10;

// Card #703: Dutch keeps the texts the callers formatted, word for word.
// Another language formats the raw date, amount and term itself.
function localizeFacts(params: SendBrandedPaymentReminderParams, language: EmailLanguage) {
  const { locale, translate } = language;
  if (locale === 'nl') {
    return params satisfies LocalizedFacts;
  }
  return {
    startDate: params.startDateIso
      ? formatCalendarDate(params.startDateIso.slice(0, ISO_DATE_LENGTH), locale)
      : params.startDate,
    outstandingBalance:
      params.outstandingAmount === undefined
        ? params.outstandingBalance
        : formatCurrency(params.outstandingAmount, locale),
    deadline: params.deadline && localizePaymentDeadline(params.deadline, translate),
  } satisfies LocalizedFacts;
}

async function recipientLanguage(params: SendBrandedPaymentReminderParams) {
  const locale = await resolveRecipientLocale({
    organizationId: params.organizationId ?? null,
    email: params.to,
  });
  return emailLanguageFor(locale);
}

export const sendBrandedPaymentReminder = async (params: SendBrandedPaymentReminderParams) => {
  const { to, customerName, bookingNumber, tripName, startDate, startDateIso } = params;
  const { paymentLink, branding, organizationId } = params;
  try {
    const language = await recipientLanguage(params);
    const subject = paymentReminderSubject(tripName, startDateIso ?? startDate, language);
    const facts = localizeFacts(params, language);

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: PaymentReminderEmail({
        customerName,
        bookingNumber,
        tripName,
        startDate: facts.startDate,
        startDateIso,
        outstandingBalance: facts.outstandingBalance,
        paymentLink,
        deadline: facts.deadline,
        branding,
        language,
      }),
    });

    if (data && !data.error) {
      await logEmailToDB({
        bookingNumber,
        email: to,
        subject,
        category: 'payment_reminder',
        organizationId: organizationId || null,
        locale: language.locale,
      });
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
