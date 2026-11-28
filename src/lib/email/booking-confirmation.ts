'use server';

import { BookingConfirmationEmail, type BookingLine } from '@/emails/BookingConfirmationEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';
import type { OfficeDeposit } from '@/lib/utils/office-payment-deposit';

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
}

export const sendBookingConfirmation = async ({
  to,
  bookingDetails,
  organization,
  portalLink,
}: SendConfirmationParams) => {
  const finalPortalLink = portalLink || `https://rihlaah.com/dashboard/reiziger`;

  const lines: BookingLine[] = [
    {
      description: `${bookingDetails.tripName} - Reizigers`,
      quantity: bookingDetails.pilgrimCount,
    },
  ];

  const branding: EmailBranding = {
    logoUrl: '',
    headerBackgroundColor: '#1F2937',
    buttonColor: '#2563EB',
    companyName: organization.name,
    companyEmail: organization.email,
    companyPhone: organization.phone || '',
  };

  try {
    const data = await resend.emails.send({
      from: `${organization.name} <bookings@mail.rihlaah.com>`,
      to: [to],
      cc: [organization.email],
      replyTo: organization.email,
      subject: `Boeking Bevestigd: ${bookingDetails.tripName}`,
      react: BookingConfirmationEmail({
        customerName: bookingDetails.customerName,
        bookingNumber: bookingDetails.bookingNumber,
        tripName: bookingDetails.tripName,
        startDate: bookingDetails.startDate,
        endDate: bookingDetails.endDate,
        lines,
        totalAmount: bookingDetails.totalAmount,
        depositAmount: bookingDetails.depositAmount,
        outstandingAmount: bookingDetails.outstandingAmount,
        portalLink: finalPortalLink,
        branding,
      }),
    });

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};

interface SendBrandedBookingConfirmationParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  startDate: string;
  endDate: string;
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

export const sendBrandedBookingConfirmation = async (
  params: SendBrandedBookingConfirmationParams,
) => {
  const { to, bookingNumber, tripName, branding, organizationId, attachments, ...emailProps } =
    params;
  const ccOrganization = params.ccOrganization ?? true;
  const subject = `Boeking Bevestigd: ${tripName} (${bookingNumber})`;

  try {
    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      cc: ccOrganization ? [branding.companyEmail] : undefined,
      replyTo: branding.companyEmail,
      subject,
      react: BookingConfirmationEmail({
        ...emailProps,
        bookingNumber,
        tripName,
        branding,
        isCashPayment: params.isCashPayment ?? false,
      }),
      ...(attachments?.length ? { attachments } : {}),
    });

    if (data?.error) {
      return { success: false, error: data.error };
    }

    await logEmailToDB({
      bookingNumber,
      email: to,
      subject,
      category: 'booking_confirmation',
      organizationId: organizationId || null,
    });

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
