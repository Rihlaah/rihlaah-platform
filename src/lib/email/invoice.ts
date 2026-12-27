import 'server-only';

import { InvoiceEmail, type InvoiceLine, invoiceSubject } from '@/emails/InvoiceEmail';

import { logEmailToDB } from './client';
import { type EmailLanguage } from './email-language';
import { localizedAmount, localizedDate } from './localized-facts';
import { resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendInvoiceEmailParams {
  to: string;
  customerName: string;
  invoiceNumber: string;
  bookingNumber: string;
  totalAmount: string;
  // Card #703: the raw amount behind the Dutch text, and the organisation for the language.
  totalAmountValue?: number;
  organizationId?: string | null;
  pdfBuffer: Buffer;
  organization: {
    name: string;
    email: string;
    phone?: string;
  };
}

const LEGACY_FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Ubuntu, sans-serif";

// A value kept left-to-right inside Arabic text; plain in the other languages.
function legacyValue(language: EmailLanguage, value: string): string {
  return language.locale === 'ar' ? `<bdi dir="ltr">${value}</bdi>` : value;
}

// The Dutch HTML stays as it was; the other languages mark theirs (lang, dir).
function legacyAttributes(language: EmailLanguage): string {
  if (language.locale === 'nl') {
    return '';
  }
  return language.locale === 'ar' ? ' lang="ar" dir="rtl"' : ` lang="${language.locale}"`;
}

function buildLegacyInvoiceHtml(params: SendInvoiceEmailParams, language: EmailLanguage): string {
  const { invoiceNumber, bookingNumber, organization } = params;
  const { translate } = language;
  const customerName = params.customerName || translate('common.fallbackClientName');
  const value = (text: string) => legacyValue(language, text);
  const totalAmount = localizedAmount(language, params.totalAmount, params.totalAmountValue);
  const phoneHtml = organization.phone ? `<br/>${value(organization.phone)}` : '';
  const direction = legacyAttributes(language);

  return `
    <div${direction} style="font-family: ${LEGACY_FONT}; max-width: 600px; margin: 0 auto; padding: 20px;">
      <h2 style="color: #333; margin-bottom: 20px;">${translate('invoice.legacyHeading', { invoiceNumber: value(invoiceNumber) })}</h2>
      <p style="color: #333; font-size: 16px; line-height: 26px;">${translate('common.greeting', { name: customerName })}</p>
      <p style="color: #333; font-size: 16px; line-height: 26px;">${translate('invoice.legacyIntro', { bookingNumber: `<strong>${value(bookingNumber)}</strong>` })}</p>
      <div style="background-color: #f9f9f9; border-radius: 8px; padding: 20px; margin: 24px 0;">
        <p style="margin: 0; color: #333; font-size: 16px;">
          <strong>${translate('invoice.legacyNumberLabel')}</strong> ${value(invoiceNumber)}<br/>
          <strong>${translate('invoice.legacyBookingLabel')}</strong> ${value(bookingNumber)}<br/>
          <strong>${translate('invoice.legacyTotalLabel')}</strong> ${value(totalAmount)}
        </p>
      </div>
      <p style="color: #333; font-size: 16px; line-height: 26px;">${translate('invoice.legacyPdfNote')}</p>
      <p style="color: #333; font-size: 16px; line-height: 26px;">${translate('invoice.legacyQuestions')}</p>
      <hr style="border: none; border-top: 1px solid #eee; margin: 32px 0;" />
      <p style="color: #666; font-size: 14px; line-height: 24px;">${translate('invoice.legacySignoff')}<br/><strong>${organization.name}</strong><br/>${value(organization.email)}${phoneHtml}</p>
    </div>
  `;
}

export const sendInvoiceEmail = async (params: SendInvoiceEmailParams) => {
  const { to, invoiceNumber, pdfBuffer, organization } = params;

  try {
    const language = await resolveEmailLanguage({
      organizationId: params.organizationId ?? null,
      email: to,
    });
    const data = await sendEmail(
      params.organizationId,
      {
        from: rihlaahFrom(organization.name),
        to: [to],
        replyTo: organization.email,
        subject: language.translate('invoice.legacySubject', { invoiceNumber }),
        html: buildLegacyInvoiceHtml(params, language),
        attachments: [{ filename: `factuur-${invoiceNumber}.pdf`, content: pdfBuffer }],
      },
      'invoice',
    );

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};

interface SendBrandedInvoiceEmailParams {
  to: string;
  customerName: string;
  invoiceNumber: string;
  invoiceDate: string;
  // Card #703: the calendar day behind the Dutch text above (YYYY-MM-DD).
  invoiceDateValue?: string;
  bookingNumber: string;
  lines: InvoiceLine[];
  totalAmount: number;
  isCreditNote?: boolean;
  originalInvoiceNumber?: string;
  pdfBuffer: Buffer;
  branding: EmailBranding;
  organizationId?: string | null;
}

export const sendBrandedInvoiceEmail = async (params: SendBrandedInvoiceEmailParams) => {
  const { to, invoiceNumber, bookingNumber, pdfBuffer, branding, organizationId } = params;
  const isCreditNote = params.isCreditNote ?? false;
  const documentType = isCreditNote ? 'Creditnota' : 'Factuur';

  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = invoiceSubject({ invoiceNumber, bookingNumber, isCreditNote, language });
    const data = await sendEmail(
      organizationId,
      {
        from: rihlaahFrom(branding.companyName),
        to: [to],
        replyTo: branding.companyEmail,
        subject,
        react: InvoiceEmail({
          ...params,
          customerName: params.customerName || language.translate('common.fallbackClientName'),
          invoiceDate: localizedDate(language, params.invoiceDate, params.invoiceDateValue),
          isCreditNote,
          language,
        }),
        attachments: [
          { filename: `${documentType.toLowerCase()}-${invoiceNumber}.pdf`, content: pdfBuffer },
        ],
      },
      'invoice',
    );

    if (data && !data.error) {
      await logEmailToDB({
        bookingNumber,
        email: to,
        subject,
        category: 'invoice',
        organizationId: organizationId || null,
        locale: language.locale,
      });
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
