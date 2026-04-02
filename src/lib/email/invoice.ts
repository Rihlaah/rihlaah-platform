'use server';

import { InvoiceEmail, type InvoiceLine } from '@/emails/InvoiceEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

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

function buildLegacyInvoiceHtml(params: SendInvoiceEmailParams): string {
  const { customerName, invoiceNumber, bookingNumber, totalAmount, organisation } = params;
  const phoneHtml = organisation.phone ? `<br/>${organisation.phone}` : '';

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Ubuntu, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
      <h2 style="color: #333; margin-bottom: 20px;">Factuur ${invoiceNumber}</h2>
      <p style="color: #333; font-size: 16px; line-height: 26px;">Beste ${customerName},</p>
      <p style="color: #333; font-size: 16px; line-height: 26px;">Hierbij ontvangt u de factuur voor uw boeking <strong>${bookingNumber}</strong>.</p>
      <div style="background-color: #f9f9f9; border-radius: 8px; padding: 20px; margin: 24px 0;">
        <p style="margin: 0; color: #333; font-size: 16px;">
          <strong>Factuurnummer:</strong> ${invoiceNumber}<br/>
          <strong>Boekingsnummer:</strong> ${bookingNumber}<br/>
          <strong>Totaalbedrag:</strong> ${totalAmount}
        </p>
      </div>
      <p style="color: #333; font-size: 16px; line-height: 26px;">De factuur vindt u als PDF-bijlage bij deze e-mail.</p>
      <p style="color: #333; font-size: 16px; line-height: 26px;">Heeft u vragen over deze factuur? Neem gerust contact met ons op.</p>
      <hr style="border: none; border-top: 1px solid #eee; margin: 32px 0;" />
      <p style="color: #666; font-size: 14px; line-height: 24px;">Met vriendelijke groet,<br/><strong>${organisation.name}</strong><br/>${organisation.email}${phoneHtml}</p>
    </div>
  `;
}

export const sendInvoiceEmail = async (params: SendInvoiceEmailParams) => {
  const { to, invoiceNumber, pdfBuffer, organisation } = params;

  try {
    const data = await resend.emails.send({
      from: `${organisation.name} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: organisation.email,
      subject: `Factuur ${invoiceNumber} voor uw boeking`,
      html: buildLegacyInvoiceHtml(params),
      attachments: [{ filename: `factuur-${invoiceNumber}.pdf`, content: pdfBuffer }],
    });

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send invoice email:', error);
    return { success: false, error };
  }
};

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
  organisationId?: string | null;
}

export const sendBrandedInvoiceEmail = async (params: SendBrandedInvoiceEmailParams) => {
  const { to, invoiceNumber, bookingNumber, pdfBuffer, branding, organisationId } = params;
  const isCreditNote = params.isCreditNote ?? false;
  const documentType = isCreditNote ? 'Creditnota' : 'Factuur';
  const subject = `${documentType} ${invoiceNumber} voor uw boeking ${bookingNumber}`;

  try {
    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: InvoiceEmail({ ...params, isCreditNote }),
      attachments: [
        { filename: `${documentType.toLowerCase()}-${invoiceNumber}.pdf`, content: pdfBuffer },
      ],
    });

    if (data && !data.error) {
      await logEmailToDB({
        bookingNumber,
        email: to,
        subject,
        category: 'invoice',
        organisationId: organisationId || null,
      });
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded invoice email:', error);
    return { success: false, error };
  }
};
