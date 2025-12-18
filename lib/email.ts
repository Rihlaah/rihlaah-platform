import { Resend } from 'resend';
import { BookingConfirmationEmail } from '../emails/BookingConfirmationEmail';
import { AccountActivationEmail } from '../emails/AccountActivationEmail';
import { PasswordResetEmail } from '../emails/PasswordResetEmail';

const resend = new Resend(process.env.RESEND_API_KEY);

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
  
  const formatMoney = (amount: number) => 
    new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(amount);

  // Fallback portal link if not provided
  const finalPortalLink = portalLink || `https://rihlaah.com/dashboard/reiziger`;

  try {
    const data = await resend.emails.send({
      // FIX: Gebruik mail.rihlaah.com (SaaS domein) en bookings@ (Professioneel)
      from: `${organisation.name} <bookings@mail.rihlaah.com>`, 
      to: [to],
      cc: [organisation.email], 
      reply_to: organisation.email, 
      subject: `Boeking Bevestigd: ${bookingDetails.tripName}`,
      react: BookingConfirmationEmail({
        customerName: bookingDetails.customerName,
        bookingNumber: bookingDetails.bookingNumber,
        tripName: bookingDetails.tripName,
        startDate: bookingDetails.startDate,
        endDate: bookingDetails.endDate,
        pilgrimCount: bookingDetails.pilgrimCount,
        totalAmount: formatMoney(bookingDetails.totalAmount),
        depositAmount: bookingDetails.depositAmount ? formatMoney(bookingDetails.depositAmount) : undefined,
        outstandingAmount: bookingDetails.outstandingAmount ? formatMoney(bookingDetails.outstandingAmount) : undefined,
        organisationName: organisation.name,
        organisationEmail: organisation.email,
        organisationPhone: organisation.phone,
        portalLink: finalPortalLink,
      }),
    });

    console.log('Email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send email:', error);
    return { success: false, error };
  }
};

interface SendActivationEmailParams {
  to: string;
  firstName: string;
  tripName: string;
  activationLink: string;
  organisation: {
    name: string;
    email: string;
    phone?: string;
  };
}

export const sendActivationEmail = async ({
  to,
  firstName,
  tripName,
  activationLink,
  organisation,
}: SendActivationEmailParams) => {
  try {
    const data = await resend.emails.send({
      from: `${organisation.name} <bookings@mail.rihlaah.com>`,
      to: [to],
      cc: [organisation.email],
      reply_to: organisation.email,
      subject: `Activeer je account voor ${tripName}`,
      react: AccountActivationEmail({
        firstName,
        tripName,
        activationLink,
        organisationName: organisation.name,
        organisationEmail: organisation.email,
        organisationPhone: organisation.phone,
      }),
    });

    console.log('Activation email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send activation email:', error);
    return { success: false, error };
  }
};

interface SendPasswordResetEmailParams {
  to: string;
  firstName: string;
  resetLink: string;
  organisation: {
    name: string;
    email: string;
    phone?: string;
  };
}

export const sendPasswordResetEmail = async ({
  to,
  firstName,
  resetLink,
  organisation,
}: SendPasswordResetEmailParams) => {
  try {
    const data = await resend.emails.send({
      from: `${organisation.name} <bookings@mail.rihlaah.com>`,
      to: [to],
      cc: [organisation.email],
      reply_to: organisation.email,
      subject: `Stel je wachtwoord opnieuw in`,
      react: PasswordResetEmail({
        firstName,
        resetLink,
        organisationName: organisation.name,
        organisationEmail: organisation.email,
        organisationPhone: organisation.phone,
      }),
    });

    console.log('Password reset email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send password reset email:', error);
    return { success: false, error };
  }
};
