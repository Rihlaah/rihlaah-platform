import 'server-only';

import { AccountActivationEmail, accountActivationSubject } from '@/emails/AccountActivationEmail';

import { logEmailToDB } from './client';
import { type EmailLanguage } from './email-language';
import { localizedDate } from './localized-facts';
import { groupRecipientsByLanguage, resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedActivationEmailParams {
  to: string;
  // `null` = unknown: the language of the mail writes the stand-in.
  firstName: string | null;
  tripName?: string;
  tripStartDate?: string;
  tripEndDate?: string;
  // Card #703: the raw dates behind the Dutch texts above.
  tripStartDateValue?: string | null;
  tripEndDateValue?: string | null;
  activationLink: string;
  branding: EmailBranding;
  ccOrganization?: boolean;
  organizationId?: string | null;
  isOrganizer?: boolean;
}

function localizedTripDates(params: SendBrandedActivationEmailParams, language: EmailLanguage) {
  const { tripStartDate, tripEndDate, tripStartDateValue, tripEndDateValue } = params;
  return {
    tripStartDate: tripStartDate && localizedDate(language, tripStartDate, tripStartDateValue),
    tripEndDate: tripEndDate && localizedDate(language, tripEndDate, tripEndDateValue),
  };
}

export const sendBrandedActivationEmail = async (params: SendBrandedActivationEmailParams) => {
  const { to, firstName, tripName, activationLink, branding, organizationId, isOrganizer } = params;

  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = accountActivationSubject(tripName, language);

    const data = await sendEmail(organizationId, {
      from: rihlaahFrom(branding.companyName),
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: AccountActivationEmail({
        firstName,
        tripName,
        ...localizedTripDates(params, language),
        activationLink,
        branding,
        isOrganizer,
        language,
      }),
    });

    if (data?.error) {
      return { success: false, error: data.error };
    }

    await logEmailToDB({
      email: to,
      subject,
      category: 'account_activation',
      organizationId: organizationId || null,
      locale: language.locale,
    });

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};

interface SendActivationEmailParams {
  to: string;
  firstName: string;
  tripName: string;
  activationLink: string;
  organization: {
    name: string;
    email: string;
    phone?: string;
  };
  organizationId?: string | null;
}

export const sendActivationEmail = async ({
  to,
  firstName,
  tripName,
  activationLink,
  organization,
  organizationId,
}: SendActivationEmailParams) => {
  const branding: EmailBranding = {
    logoUrl: '',
    headerBackgroundColor: '#1F2937',
    buttonColor: '#2563EB',
    companyName: organization.name,
    companyEmail: organization.email,
    companyPhone: organization.phone || '',
  };

  try {
    const groups = await groupRecipientsByLanguage([
      { address: to, role: 'to', query: { organizationId: organizationId ?? null, email: to } },
      {
        address: organization.email,
        role: 'cc',
        query: { organizationId: organizationId ?? null, email: organization.email },
      },
    ]);
    const results = await Promise.all(
      groups.map((group) =>
        sendEmail(organizationId, {
          from: rihlaahFrom(organization.name),
          to: group.to,
          cc: group.cc.length > 0 ? group.cc : undefined,
          replyTo: organization.email,
          subject: accountActivationSubject(tripName, group.language),
          react: AccountActivationEmail({
            firstName,
            tripName,
            activationLink,
            branding,
            language: group.language,
          }),
        }),
      ),
    );

    // The first group is the booker's; a copy in another language is a mail of its own.
    return { success: true, data: results[0] };
  } catch (error) {
    return { success: false, error };
  }
};
