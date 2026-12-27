import 'server-only';

import {
  BookingConfirmationEmail,
  type BookingConfirmationEmailProps,
  bookingConfirmationSubject,
  type BookingLine,
} from '@/emails/BookingConfirmationEmail';

import { logEmailToDB } from './client';
import { localizedDate } from './localized-facts';
import { groupRecipientsByLanguage, type RecipientLanguageGroup } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { EmailLanguage } from './email-language';
import type { EmailBranding } from '@/emails/EmailLayout';
import type { OfficeDeposit } from '@/lib/utils/office-payment-deposit';

// Card #703: the booker gets the confirmation in their language. The copy for
// the organisation (cc) is written in the language of the organisation's
// address; when that differs it is a second mail, never one mixed mail.

interface SendConfirmationParams {
  to: string;
  bookingDetails: {
    customerName: string;
    bookingNumber: string;
    tripName: string;
    startDate: string;
    endDate: string;
    pilgrimCount: number;
    totalAmount: number;
    depositAmount?: number;
    outstandingAmount?: number;
  };
  organization: {
    name: string;
    email: string;
    phone?: string;
  };
  portalLink?: string;
  organizationId?: string | null;
}

// What does not depend on the language of the recipient. The Dutch texts of
// the dates and the missing names are resolved per language in propsFor.
type MailProps = Omit<BookingConfirmationEmailProps, 'language' | 'customerName' | 'tripName'> & {
  customerName: string | null;
  tripName: string | null;
  startDateValue?: string | null;
  endDateValue?: string | null;
};

interface ConfirmationMail {
  organizationId?: string | null;
  from: string;
  replyTo: string;
  props: MailProps;
  subjectBookingNumber: string | null;
  attachments?: BookingConfirmationAttachment[];
}

function propsFor(props: MailProps, language: EmailLanguage): BookingConfirmationEmailProps {
  const { startDateValue, endDateValue, ...rest } = props;
  return {
    ...rest,
    customerName: props.customerName || language.translate('common.fallbackCustomerName'),
    tripName: props.tripName || language.translate('common.fallbackTripName'),
    startDate: localizedDate(language, props.startDate, startDateValue),
    endDate: localizedDate(language, props.endDate, endDateValue),
    language,
  };
}

function confirmationProps(params: SendBrandedBookingConfirmationParams): MailProps {
  return {
    customerName: params.customerName,
    bookingNumber: params.bookingNumber,
    tripName: params.tripName,
    startDate: params.startDate,
    endDate: params.endDate,
    startDateValue: params.startDateValue,
    endDateValue: params.endDateValue,
    lines: params.lines,
    totalAmount: params.totalAmount,
    totalPaid: params.totalPaid,
    outstandingBalance: params.outstandingBalance,
    depositAmount: params.depositAmount,
    outstandingAmount: params.outstandingAmount,
    isCashPayment: params.isCashPayment ?? false,
    officeDeposit: params.officeDeposit,
    portalLink: params.portalLink,
    branding: params.branding,
  };
}

function copyOrganization(branding: EmailBranding, organizationId: string | null | undefined) {
  return [
    {
      address: branding.companyEmail,
      role: 'cc' as const,
      query: { organizationId: organizationId ?? null, email: branding.companyEmail },
    },
  ];
}

function recipientsOf(params: {
  to: string;
  copy: boolean;
  branding: EmailBranding;
  organizationId: string | null | undefined;
}) {
  const booker = {
    address: params.to,
    role: 'to' as const,
    query: { organizationId: params.organizationId ?? null, email: params.to },
  };
  return params.copy
    ? [booker, ...copyOrganization(params.branding, params.organizationId)]
    : [booker];
}

async function sendToGroup(mail: ConfirmationMail, group: RecipientLanguageGroup) {
  const props = propsFor(mail.props, group.language);
  const subject = bookingConfirmationSubject(
    props.tripName,
    mail.subjectBookingNumber,
    group.language,
  );
  const data = await sendEmail(
    mail.organizationId,
    {
      from: mail.from,
      to: group.to,
      cc: group.cc.length > 0 ? group.cc : undefined,
      replyTo: mail.replyTo,
      subject,
      react: BookingConfirmationEmail(props),
      ...(mail.attachments?.length ? { attachments: mail.attachments } : {}),
    },
    'booking_confirmation',
  );
  return { data, subject };
}

function legacyConfirmationMail(params: SendConfirmationParams): ConfirmationMail {
  const { bookingDetails, organization } = params;
  const branding: EmailBranding = {
    logoUrl: '',
    headerBackgroundColor: '#1F2937',
    buttonColor: '#2563EB',
    companyName: organization.name,
    companyEmail: organization.email,
    companyPhone: organization.phone || '',
  };
  const lines: BookingLine[] = [
    {
      description: `${bookingDetails.tripName} - Reizigers`,
      quantity: bookingDetails.pilgrimCount,
      kind: 'travellers',
      reference: bookingDetails.tripName,
    },
  ];
  return {
    organizationId: params.organizationId,
    from: rihlaahFrom(organization.name),
    replyTo: organization.email,
    subjectBookingNumber: null,
    props: {
      customerName: bookingDetails.customerName,
      bookingNumber: bookingDetails.bookingNumber,
      tripName: bookingDetails.tripName,
      startDate: bookingDetails.startDate,
      endDate: bookingDetails.endDate,
      lines,
      totalAmount: bookingDetails.totalAmount,
      depositAmount: bookingDetails.depositAmount,
      outstandingAmount: bookingDetails.outstandingAmount,
      portalLink: params.portalLink || `https://rihlaah.com/dashboard/reiziger`,
      branding,
    },
  };
}

export const sendBookingConfirmation = async (params: SendConfirmationParams) => {
  const mail = legacyConfirmationMail(params);
  try {
    const groups = await groupRecipientsByLanguage(
      recipientsOf({
        to: params.to,
        copy: true,
        branding: mail.props.branding,
        organizationId: params.organizationId,
      }),
    );
    const sent = await sendGroups(mail, groups);
    return { success: true, data: sent.data };
  } catch (error) {
    return { success: false, error };
  }
};

interface SendBrandedBookingConfirmationParams {
  to: string;
  customerName: string | null;
  bookingNumber: string;
  tripName: string | null;
  startDate: string;
  endDate: string;
  // Card #703: the raw dates behind the Dutch texts above (null = not known).
  startDateValue?: string | null;
  endDateValue?: string | null;
  lines: BookingLine[];
  totalAmount: number;
  totalPaid?: number;
  outstandingBalance?: number;
  depositAmount?: number;
  outstandingAmount?: number;
  isCashPayment?: boolean;
  officeDeposit?: OfficeDeposit | null;
  portalLink: string;
  branding: EmailBranding;
  ccOrganization?: boolean;
  organizationId?: string | null;
  attachments?: BookingConfirmationAttachment[];
}

export interface BookingConfirmationAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

// The mail the booker received is the one that is logged; the first group is
// always the booker's.
async function sendGroups(mail: ConfirmationMail, groups: RecipientLanguageGroup[]) {
  const [bookerGroup, ...copyGroups] = groups;
  const booker = await sendToGroup(mail, bookerGroup);
  if (booker.data?.error) {
    return { ...booker, language: bookerGroup.language };
  }
  for (const group of copyGroups) {
    await sendToGroup(mail, group).catch((error) =>
      console.error('[booking-confirmation] copy for the organisation failed:', error),
    );
  }
  return { ...booker, language: bookerGroup.language };
}

export const sendBrandedBookingConfirmation = async (
  params: SendBrandedBookingConfirmationParams,
) => {
  const { to, bookingNumber, branding, organizationId, attachments } = params;
  const mail: ConfirmationMail = {
    organizationId,
    from: rihlaahFrom(branding.companyName),
    replyTo: branding.companyEmail,
    subjectBookingNumber: bookingNumber,
    attachments,
    props: confirmationProps(params),
  };

  try {
    const groups = await groupRecipientsByLanguage(
      recipientsOf({ to, copy: params.ccOrganization ?? true, branding, organizationId }),
    );
    const sent = await sendGroups(mail, groups);
    if (sent.data?.error) {
      return { success: false, error: sent.data.error };
    }

    await logEmailToDB({
      bookingNumber,
      email: to,
      subject: sent.subject,
      category: 'booking_confirmation',
      organizationId: organizationId || null,
      locale: sent.language.locale,
    });

    return { success: true, data: sent.data };
  } catch (error) {
    return { success: false, error };
  }
};
