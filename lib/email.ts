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
