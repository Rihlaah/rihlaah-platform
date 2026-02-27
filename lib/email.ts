'use server';

import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

import { AccountActivationEmail } from '../emails/AccountActivationEmail';
import { BookingCancellationEmail, type RefundDetails } from '../emails/BookingCancellationEmail';
import { BookingConfirmationEmail, type BookingLine } from '../emails/BookingConfirmationEmail';
import { GuideAddedEmail } from '../emails/GuideAddedEmail';
import { InvoiceEmail, type InvoiceLine } from '../emails/InvoiceEmail';
import { PasswordResetEmail } from '../emails/PasswordResetEmail';
import { PaymentReceiptEmail } from '../emails/PaymentReceiptEmail';
import { PaymentReminderEmail } from '../emails/PaymentReminderEmail';
import { ProfileCompletionReminderEmail } from '../emails/ProfileCompletionReminderEmail';

import type { EmailBranding } from '../emails/EmailLayout';

const resend = new Resend(process.env.RESEND_API_KEY);

// Initialize Supabase admin client for email logging (bypasses RLS)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

// ============================================
// Helper Function: Log Email to Database
// ============================================

/**
 * Safely logs an email to the mail_logs table.
 * This function is non-blocking and will not throw errors.
 *
 * @param bookingId - UUID of the booking (nullable)
 * @param bookingNumber - Booking number string (nullable, used to lookup bookingId if bookingId is not provided)
 * @param email - Recipient email address
 * @param subject - Email subject
 * @param category - Email category (e.g., 'booking_confirmation', 'payment_reminder')
 * @param organisationId - UUID of the organisation (nullable, used for multi-tenancy)
 */
async function logEmailToDB(
  bookingId: string | null | undefined,
  bookingNumber: string | null | undefined,
  email: string,
  subject: string,
  category: string,
  organisationId: string | null | undefined,
): Promise<void> {
  try {
    let finalBookingId: string | null = bookingId || null;
    let finalOrganisationId: string | null = organisationId || null;

    // If bookingId is not provided but bookingNumber is, try to lookup the bookingId
    if (!finalBookingId && bookingNumber) {
      const { data: booking, error: lookupError } = await supabaseAdmin
        .from('bookings')
        .select('id, organisatie_id')
        .eq('booking_number', bookingNumber)
        .single();

      if (!lookupError && booking) {
        finalBookingId = booking.id;
        // Also set organisationId from booking if not already provided
        if (!finalOrganisationId && booking.organisatie_id) {
          finalOrganisationId = booking.organisatie_id;
        }
      }
    }

    // If organisationId is still not set but we have a bookingId, try to get it from the booking
    if (!finalOrganisationId && finalBookingId) {
      const { data: booking, error: bookingError } = await supabaseAdmin
        .from('bookings')
        .select('organisatie_id')
        .eq('id', finalBookingId)
        .single();

      if (!bookingError && booking?.organisatie_id) {
        finalOrganisationId = booking.organisatie_id;
      }
    }

    // Insert log entry
    const { error: insertError } = await supabaseAdmin.from('mail_logs').insert({
      booking_id: finalBookingId,
      organisation_id: finalOrganisationId,
      recipient_email: email,
      subject,
      category,
    });

    if (insertError) {
      console.error('[logEmailToDB] Failed to log email:', insertError);
      // Don't throw - email was already sent successfully
    }
  } catch (error) {
    console.error('[logEmailToDB] Unexpected error while logging email:', error);
    // Don't throw - email was already sent successfully
  }
}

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
  // Fallback portal link if not provided
  const finalPortalLink = portalLink || `https://rihlaah.com/dashboard/reiziger`;

  // Create a simple booking line from pilgrimCount (legacy compatibility)
  // In the new system, detailed lines should be passed via sendBrandedBookingConfirmation
  const lines: BookingLine[] = [
    {
      description: `${bookingDetails.tripName} - Reizigers`,
      quantity: bookingDetails.pilgrimCount,
      // No prices shown in legacy mode (only count)
    },
  ];

  // Create basic branding from organisation data (legacy compatibility)
  const branding: EmailBranding = {
    logoUrl: '', // No logo in legacy mode
    headerBackgroundColor: '#1F2937', // Default dark gray
    buttonColor: '#2563EB', // Default blue
    companyName: organisation.name,
    companyEmail: organisation.email,
    companyPhone: organisation.phone || '',
  };

  try {
    const data = await resend.emails.send({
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

// ============================================
// Branded Booking Confirmation (using EmailLayout)
// ============================================

interface SendBrandedBookingConfirmationParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  startDate: string;
  endDate: string;
  lines: BookingLine[];
  totalAmount: number;
  totalPaid?: number; // NEW: Actual total paid amount
  outstandingBalance?: number; // NEW: Actual outstanding balance
  depositAmount?: number; // DEPRECATED: Keep for backwards compatibility
  outstandingAmount?: number; // DEPRECATED: Keep for backwards compatibility
  isCashPayment?: boolean;
  portalLink: string;
  branding: EmailBranding;
  ccOrganisation?: boolean;
  organisationId?: string | null; // Optional: for multi-tenancy logging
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
      reply_to: branding.companyEmail,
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

    // Log email to database (non-blocking)
    if (data && !data.error) {
      await logEmailToDB(
        null,
        bookingNumber,
        to,
        `Boeking Bevestigd: ${tripName} (${bookingNumber})`,
        'booking_confirmation',
        organisationId || null,
      );
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded booking confirmation:', error);
    return { success: false, error };
  }
};

// ============================================
// Branded Activation Email (using EmailLayout)
// ============================================

interface SendBrandedActivationEmailParams {
  to: string;
  firstName: string;
  tripName?: string; // Optional: for organizers, this will be undefined
  activationLink: string;
  branding: EmailBranding;
  ccOrganisation?: boolean;
  organisationId?: string | null; // Optional: for multi-tenancy logging
}

export const sendBrandedActivationEmail = async ({
  to,
  firstName,
  tripName,
  activationLink,
  branding,
  ccOrganisation = true, // Parameter kept for backwards compatibility, but not used
  organisationId,
}: SendBrandedActivationEmailParams) => {
  try {
    const subject = tripName
      ? `Activeer je account voor ${tripName}`
      : 'Activeer je Rihlaah account';

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      reply_to: branding.companyEmail,
      subject,
      react: AccountActivationEmail({
        firstName,
        tripName,
        activationLink,
        branding,
      }),
    });

    console.log('Branded activation email sent successfully:', data);

    // Log email to database (non-blocking)
    if (data && !data.error) {
      await logEmailToDB(null, null, to, subject, 'account_activation', organisationId || null);
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded activation email:', error);
    return { success: false, error };
  }
};

// ============================================
// Legacy Activation Email (backward compatibility)
// ============================================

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
  // Create basic branding from organisation data (legacy compatibility)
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
      reply_to: organisation.email,
      subject: `Activeer je account voor ${tripName}`,
      react: AccountActivationEmail({
        firstName,
        tripName,
        activationLink,
        branding,
      }),
    });

    console.log('Activation email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send activation email:', error);
    return { success: false, error };
  }
};

// ============================================
// Branded Password Reset Email (using EmailLayout)
// ============================================

interface SendBrandedPasswordResetEmailParams {
  to: string;
  userName?: string;
  resetLink: string;
  branding: EmailBranding;
  organisationId?: string | null; // Optional: for multi-tenancy logging
}

export const sendBrandedPasswordResetEmail = async ({
  to,
  userName,
  resetLink,
  branding,
  organisationId,
}: SendBrandedPasswordResetEmailParams) => {
  try {
    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      reply_to: branding.companyEmail,
      subject: `Stel je wachtwoord opnieuw in`,
      react: PasswordResetEmail({
        userName,
        resetLink,
        branding,
      }),
    });

    console.log('Branded password reset email sent successfully:', data);

    // Log email to database (non-blocking)
    if (data && !data.error) {
      await logEmailToDB(
        null,
        null,
        to,
        'Stel je wachtwoord opnieuw in',
        'password_reset',
        organisationId || null,
      );
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded password reset email:', error);
    return { success: false, error };
  }
};

// ============================================
// Legacy Password Reset Email (backward compatibility)
// ============================================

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
  // Create basic branding from organisation data (legacy compatibility)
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
      reply_to: organisation.email,
      subject: `Stel je wachtwoord opnieuw in`,
      react: PasswordResetEmail({
        userName: firstName,
        resetLink,
        branding,
      }),
    });

    console.log('Password reset email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send password reset email:', error);
    return { success: false, error };
  }
};

interface SendInvoiceEmailParams {
  to: string;
  customerName: string;
  invoiceNumber: string;
  bookingNumber: string;
  totalAmount: string;
  pdfBuffer: Buffer;
  organisation: {
    name: string;
    email: string;
    phone?: string;
  };
}

export const sendInvoiceEmail = async ({
  to,
  customerName,
  invoiceNumber,
  bookingNumber,
  totalAmount,
  pdfBuffer,
  organisation,
}: SendInvoiceEmailParams) => {
  try {
    const data = await resend.emails.send({
      from: `${organisation.name} <bookings@mail.rihlaah.com>`,
      to: [to],
      reply_to: organisation.email,
      subject: `Factuur ${invoiceNumber} voor uw boeking`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Ubuntu, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #333; margin-bottom: 20px;">Factuur ${invoiceNumber}</h2>
          
          <p style="color: #333; font-size: 16px; line-height: 26px;">
            Beste ${customerName},
          </p>
          
          <p style="color: #333; font-size: 16px; line-height: 26px;">
            Hierbij ontvangt u de factuur voor uw boeking <strong>${bookingNumber}</strong>.
          </p>
          
          <div style="background-color: #f9f9f9; border-radius: 8px; padding: 20px; margin: 24px 0;">
            <p style="margin: 0; color: #333; font-size: 16px;">
              <strong>Factuurnummer:</strong> ${invoiceNumber}<br/>
              <strong>Boekingsnummer:</strong> ${bookingNumber}<br/>
              <strong>Totaalbedrag:</strong> ${totalAmount}
            </p>
          </div>
          
          <p style="color: #333; font-size: 16px; line-height: 26px;">
            De factuur vindt u als PDF-bijlage bij deze e-mail.
          </p>
          
          <p style="color: #333; font-size: 16px; line-height: 26px;">
            Heeft u vragen over deze factuur? Neem gerust contact met ons op.
          </p>
          
          <hr style="border: none; border-top: 1px solid #eee; margin: 32px 0;" />
          
          <p style="color: #666; font-size: 14px; line-height: 24px;">
            Met vriendelijke groet,<br/>
            <strong>${organisation.name}</strong><br/>
            ${organisation.email}${organisation.phone ? `<br/>${organisation.phone}` : ''}
          </p>
        </div>
      `,
      attachments: [
        {
          filename: `factuur-${invoiceNumber}.pdf`,
          content: pdfBuffer,
        },
      ],
    });

    console.log('Invoice email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send invoice email:', error);
    return { success: false, error };
  }
};

// ============================================
// Branded Invoice Email (using EmailLayout)
// ============================================

interface SendBrandedInvoiceEmailParams {
  to: string;
  customerName: string;
  invoiceNumber: string;
  invoiceDate: string;
  bookingNumber: string;
  lines: InvoiceLine[];
  totalAmount: number;
  isCreditNote?: boolean;
  originalInvoiceNumber?: string;
  pdfBuffer: Buffer;
  branding: EmailBranding;
  organisationId?: string | null; // Optional: for multi-tenancy logging
}

export const sendBrandedInvoiceEmail = async ({
  to,
  customerName,
  invoiceNumber,
  invoiceDate,
  bookingNumber,
  lines,
  totalAmount,
  isCreditNote = false,
  originalInvoiceNumber,
  pdfBuffer,
  branding,
  organisationId,
}: SendBrandedInvoiceEmailParams) => {
  const documentType = isCreditNote ? 'Creditnota' : 'Factuur';

  try {
    const subject = `${documentType} ${invoiceNumber} voor uw boeking ${bookingNumber}`;

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      reply_to: branding.companyEmail,
      subject,
      react: InvoiceEmail({
        customerName,
        invoiceNumber,
        invoiceDate,
        bookingNumber,
        lines,
        totalAmount,
        isCreditNote,
        originalInvoiceNumber,
        branding,
      }),
      attachments: [
        {
          filename: `${documentType.toLowerCase()}-${invoiceNumber}.pdf`,
          content: pdfBuffer,
        },
      ],
    });

    console.log('Branded invoice email sent successfully:', data);

    // Log email to database (non-blocking)
    if (data && !data.error) {
      await logEmailToDB(null, bookingNumber, to, subject, 'invoice', organisationId || null);
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded invoice email:', error);
    return { success: false, error };
  }
};

// ============================================
// Branded Booking Cancellation Email (using EmailLayout)
// ============================================

interface SendBrandedBookingCancellationEmailParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  refundDetails: RefundDetails;
  branding: EmailBranding;
  organisationId?: string | null; // Optional: for multi-tenancy logging
}

export const sendBrandedBookingCancellationEmail = async ({
  to,
  customerName,
  bookingNumber,
  refundDetails,
  branding,
  organisationId,
}: SendBrandedBookingCancellationEmailParams) => {
  try {
    const subject = `Boeking ${bookingNumber} geannuleerd`;

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      reply_to: branding.companyEmail,
      subject,
      react: BookingCancellationEmail({
        customerName,
        bookingNumber,
        refundDetails,
        branding,
      }),
    });

    console.log('Branded booking cancellation email sent successfully:', data);

    // Log email to database (non-blocking)
    if (data && !data.error) {
      await logEmailToDB(null, bookingNumber, to, subject, 'cancellation', organisationId || null);
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded booking cancellation email:', error);
    return { success: false, error };
  }
};

// ============================================
// Branded Payment Receipt Email (using EmailLayout)
// ============================================

interface SendBrandedPaymentReceiptParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  paymentAmount: number;
  paymentMethod: string;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  paymentLink?: string;
  branding: EmailBranding;
}

export const sendBrandedPaymentReceipt = async ({
  to,
  customerName,
  bookingNumber,
  tripName,
  paymentAmount,
  paymentMethod,
  totalAmount,
  paidAmount,
  outstandingAmount,
  paymentLink,
  branding,
}: SendBrandedPaymentReceiptParams) => {
  try {
    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      reply_to: branding.companyEmail,
      subject: `Betaling ontvangen voor boeking ${bookingNumber}`,
      react: PaymentReceiptEmail({
        customerName,
        bookingNumber,
        tripName,
        paymentAmount,
        paymentMethod,
        totalAmount,
        paidAmount,
        outstandingAmount,
        paymentLink,
        branding,
      }),
    });

    console.log('Branded payment receipt email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded payment receipt email:', error);
    return { success: false, error };
  }
};

interface SendBrandedProfileReminderParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  completionLink: string;
  expiresInHours: number;
  branding: EmailBranding;
  organisationId?: string | null; // Optional: for multi-tenancy logging
}

export const sendBrandedProfileReminder = async ({
  to,
  customerName,
  bookingNumber,
  completionLink,
  expiresInHours,
  branding,
  organisationId,
}: SendBrandedProfileReminderParams) => {
  try {
    // Determine subject based on urgency (matching getUrgencyInfo logic from email template)
    let subject: string;
    if (expiresInHours < 24) {
      subject = `Urgent: We hebben je gegevens nodig voor je boeking!`;
    } else if (expiresInHours < 48) {
      subject = `Actie vereist: Link verloopt binnen 2 dagen`;
    } else {
      subject = `Herinnering: We hebben je gegevens nodig voor boeking ${bookingNumber}`;
    }

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      reply_to: branding.companyEmail,
      subject,
      react: ProfileCompletionReminderEmail({
        customerName,
        bookingNumber,
        completionLink,
        expiresInHours,
        branding,
      }),
    });

    console.log('Branded profile reminder email sent successfully:', data);

    // Log email to database (non-blocking)
    if (data && !data.error) {
      await logEmailToDB(
        null,
        bookingNumber,
        to,
        subject,
        'profile_reminder',
        organisationId || null,
      );
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded profile reminder email:', error);
    return { success: false, error };
  }
};

interface SendBrandedPaymentReminderParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  startDate: string;
  outstandingBalance: string; // Already formatted as currency
  paymentLink?: string;
  deadline?: string; // Optional deadline (default: "48 uur" for cronjob compatibility)
  branding: EmailBranding;
  organisationId?: string | null; // Optional: for multi-tenancy logging
}

export const sendBrandedPaymentReminder = async ({
  to,
  customerName,
  bookingNumber,
  tripName,
  startDate,
  outstandingBalance,
  paymentLink,
  deadline = '48 uur', // Default voor cronjob compatibiliteit
  branding,
  organisationId,
}: SendBrandedPaymentReminderParams) => {
  try {
    // Bereken tijd tot vertrek dynamisch voor subject line
    const calculateTimeUntilTrip = (startDateString: string): string => {
      try {
        const tripDate = new Date(startDateString);
        const today = new Date();

        // Reset tijd naar middernacht voor accurate dag-berekening
        today.setHours(0, 0, 0, 0);
        tripDate.setHours(0, 0, 0, 0);

        // Bereken verschil in milliseconden en converteer naar dagen
        const diffTime = tripDate.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        // Als het verschil negatief is (reis is al geweest), toon "binnenkort"
        if (diffDays < 0) {
          return 'binnenkort';
        }

        // Als minder dan 14 dagen, toon aantal dagen
        if (diffDays < 14) {
          if (diffDays === 1) {
            return '1 dag';
          }
          return `${diffDays} dagen`;
        }

        // Als 14 dagen of meer, toon aantal weken (afgerond)
        const weeks = Math.round(diffDays / 7);
        if (weeks === 1) {
          return '1 week';
        }
        return `${weeks} weken`;
      } catch (error) {
        // Fallback bij parse error
        console.error('Error calculating time until trip:', error);
        return 'binnenkort';
      }
    };

    const timeUntilTrip = calculateTimeUntilTrip(startDate);
    const subject = `Betalingsherinnering: Je ${tripName} reis over ${timeUntilTrip}`;

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      reply_to: branding.companyEmail,
      subject,
      react: PaymentReminderEmail({
        customerName,
        bookingNumber,
        tripName,
        startDate,
        outstandingBalance,
        paymentLink,
        deadline, // Pass deadline to template
        branding,
      }),
    });

    console.log('Branded payment reminder email sent successfully:', data);

    // Log email to database (non-blocking)
    if (data && !data.error) {
      await logEmailToDB(
        null,
        bookingNumber,
        to,
        subject,
        'payment_reminder',
        organisationId || null,
      );
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded payment reminder email:', error);
    return { success: false, error };
  }
};

// ============================================
// Branded Guide Activation Email (using AccountActivationEmail)
// ============================================

interface SendBrandedGuideActivationEmailParams {
  to: string;
  firstName: string;
  activationLink: string;
  branding: EmailBranding;
}

export const sendBrandedGuideActivationEmail = async ({
  to,
  firstName,
  activationLink,
  branding,
}: SendBrandedGuideActivationEmailParams) => {
  try {
    const subject = 'Activeer je Rihlaah account';

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      reply_to: branding.companyEmail,
      subject,
      react: AccountActivationEmail({
        firstName,
        tripName: undefined, // Geen tripName = Rihlaah branding
        activationLink,
        branding,
      }),
    });

    console.log('Branded guide activation email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded guide activation email:', error);
    return { success: false, error };
  }
};

// ============================================
// Branded Guide Added Email (using GuideAddedEmail)
// ============================================

interface SendBrandedGuideAddedEmailParams {
  to: string;
  firstName: string;
  organizationName: string;
  branding: EmailBranding;
}

export const sendBrandedGuideAddedEmail = async ({
  to,
  firstName,
  organizationName,
  branding,
}: SendBrandedGuideAddedEmailParams) => {
  try {
    const subject = `Je bent toegevoegd als begeleider bij ${organizationName}`;

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      reply_to: branding.companyEmail,
      subject,
      react: GuideAddedEmail({
        firstName,
        organizationName,
        branding,
      }),
    });

    console.log('Branded guide added email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded guide added email:', error);
    return { success: false, error };
  }
};

// Note: Types should be imported directly from their source:
// - EmailBranding from '@/emails/EmailLayout'
// - InvoiceLine from '@/emails/InvoiceEmail'
// - RefundDetails from '@/emails/BookingCancellationEmail'
