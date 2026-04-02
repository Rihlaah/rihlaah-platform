'use server';

import { BookingConfirmationEmail, type BookingLine } from '@/emails/BookingConfirmationEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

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
  organisation: {
    name: string;
    email: string;
    phone?: string;
  };
  portalLink?: string;
}

export const sendBookingConfirmation = async ({
  to,
  bookingDetails,
  organisation,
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
    companyName: organisation.name,
    companyEmail: organisation.email,
    companyPhone: organisation.phone || '',
  };

  try {
    const data = await resend.emails.send({
      from: `${organisation.name} <bookings@mail.rihlaah.com>`,
      to: [to],
      cc: [organisation.email],
      replyTo: organisation.email,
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

    console.log('Email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send email:', error);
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
  portalLink: string;
  branding: EmailBranding;
  ccOrganisation?: boolean;
  organisationId?: string | null;
}

export const sendBrandedBookingConfirmation = async ({
  to,
  customerName,
  bookingNumber,
  tripName,
  startDate,
  endDate,
  lines,
  totalAmount,
  totalPaid,
  outstandingBalance,
  depositAmount,
  outstandingAmount,
  isCashPayment = false,
  portalLink,
  branding,
  ccOrganisation = true,
  organisationId,
}: SendBrandedBookingConfirmationParams) => {
  try {
    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      cc: ccOrganisation ? [branding.companyEmail] : undefined,
      replyTo: branding.companyEmail,
      subject: `Boeking Bevestigd: ${tripName} (${bookingNumber})`,
      react: BookingConfirmationEmail({
        customerName,
        bookingNumber,
        tripName,
        startDate,
        endDate,
        lines,
        totalAmount,
        totalPaid,
        outstandingBalance,
        depositAmount,
        outstandingAmount,
        isCashPayment,
        portalLink,
        branding,
      }),
    });

    console.log('Branded booking confirmation sent successfully:', data);

    if (data && !data.error) {
      await logEmailToDB({
        bookingNumber,
        email: to,
        subject: `Boeking Bevestigd: ${tripName} (${bookingNumber})`,
        category: 'booking_confirmation',
        organisationId: organisationId || null,
      });
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded booking confirmation:', error);
    return { success: false, error };
  }
};
