import 'server-only';

import { formatCalendarDate, formatCurrency } from '@/lib/i18n/format';
import { PaymentReminderEmail, paymentReminderSubject } from '@/emails/PaymentReminderEmail';

import { logEmailToDB } from './client';
import { type EmailLanguage } from './email-language';
import { bookerNameFor, tripNameFor } from './localized-facts';
import { localizePaymentDeadline } from './payment-deadline';
import { resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedPaymentReminderParams {
  to: string;
  // `null` = unknown: the language of the mail writes the stand-in.
  customerName: string | null;
  bookingNumber: string;
  tripName: string | null;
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

export const sendBrandedPaymentReminder = async (params: SendBrandedPaymentReminderParams) => {
  const { to, customerName, bookingNumber, tripName, startDate, startDateIso } = params;
  const { paymentLink, branding, organizationId } = params;
  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const resolvedTripName = tripNameFor(language, tripName);
    const subject = paymentReminderSubject(resolvedTripName, startDateIso ?? startDate, language);
    const facts = localizeFacts(params, language);

    const data = await sendEmail(
      organizationId,
      {
        from: rihlaahFrom(branding.companyName),
        to: [to],
        replyTo: branding.companyEmail,
        subject,
        react: PaymentReminderEmail({
          customerName: bookerNameFor(language, customerName),
          bookingNumber,
          tripName: resolvedTripName,
          startDate: facts.startDate,
          startDateIso,
          outstandingBalance: facts.outstandingBalance,
          paymentLink,
          deadline: facts.deadline,
          branding,
          language,
        }),
      },
      'payment_reminder',
    );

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
