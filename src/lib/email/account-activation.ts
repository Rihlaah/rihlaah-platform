import 'server-only';

import { AccountActivationEmail, accountActivationSubject } from '@/emails/AccountActivationEmail';

import { companyAccountFromHeader } from './account-sender';
import { logEmailToDB } from './client';
import { type EmailLanguage } from './email-language';
import { localizedDate } from './localized-facts';
import { accountMailStyle } from './mail-style';
import { groupRecipientsByLanguage, resolveEmailLanguage } from './recipient-language';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';
import type { AppOfLogin } from '@/lib/types/app-of-login';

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
  /** Card #819: only for a login of another app than Rihlaah. */
  app?: AppOfLogin;
  /** Card #819: an organizer or marketer: Rihlaah's sender and style. */
  platformLogin?: boolean;
}

function localizedTripDates(params: SendBrandedActivationEmailParams, language: EmailLanguage) {
  const { tripStartDate, tripEndDate, tripStartDateValue, tripEndDateValue } = params;
  return {
    tripStartDate: tripStartDate && localizedDate(language, tripStartDate, tripStartDateValue),
    tripEndDate: tripEndDate && localizedDate(language, tripEndDate, tripEndDateValue),
  };
}

export const sendBrandedActivationEmail = async (params: SendBrandedActivationEmailParams) => {
  const { to, firstName, activationLink, organizationId, app, platformLogin } = params;
  // A platform login gets the organizer's mail, whatever the reason it is invited for.
  const tripName = platformLogin ? undefined : params.tripName;
  const isOrganizer = platformLogin || params.isOrganizer;
  const { branding, senderOrganizationId, from } = accountMailStyle(params);

  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = accountActivationSubject(tripName, language, app?.appName);

    const data = await sendEmail(
      senderOrganizationId,
      {
        from,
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
          app,
        }),
      },
      'account_activation',
    );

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

function plainBrandingOf(organization: SendActivationEmailParams['organization']): EmailBranding {
  return {
    logoUrl: '',
    headerBackgroundColor: '#1F2937',
    buttonColor: '#2563EB',
    companyName: organization.name,
    companyEmail: organization.email,
    companyPhone: organization.phone || '',
  };
}

export const sendActivationEmail = async ({
  to,
  firstName,
  tripName,
  activationLink,
  organization,
  organizationId,
}: SendActivationEmailParams) => {
  const branding = plainBrandingOf(organization);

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
        sendEmail(
          organizationId,
          {
            from: companyAccountFromHeader(organization.name),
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
          },
          'account_activation',
        ),
      ),
    );

    // The first group is the booker's; a copy in another language is a mail of its own.
    return { success: true, data: results[0] };
  } catch (error) {
    return { success: false, error };
  }
};
