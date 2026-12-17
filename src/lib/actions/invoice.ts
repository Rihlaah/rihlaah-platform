'use server';

import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { type InvoiceMailTarget, mayMailInvoice } from '@/lib/services/invoice/invoice-mail-access';
import {
  type EmailInvoiceResult,
  emailInvoiceToCustomer as emailInvoiceService,
  emailInvoiceToCustomerLegacy as emailInvoiceLegacyService,
} from '@/lib/services/invoice/invoice-service';
import { renderInvoicePdf } from '@/lib/services/invoice/render-invoice-pdf';

import type { Translate } from '@/lib/i18n/translate';

async function renderInvoicePdfBuffer(invoiceId: string): Promise<Buffer> {
  return (await renderInvoicePdf(invoiceId)).buffer;
}

/** The refusal for a caller who may not mail this invoice; null when allowed. */
async function refuseUnlessAllowed(
  target: InvoiceMailTarget,
  translate: Translate,
): Promise<EmailInvoiceResult | null> {
  try {
    if (await mayMailInvoice(target)) {
      return null;
    }
    return { success: false, message: translate('noInvoiceAccess') };
  } catch (error: unknown) {
    console.error('[actions/invoice] access check failed:', error);
    return { success: false, message: translate('unexpected') };
  }
}

/**
 * Card #650: mails the server-rendered PDF, the same file the app downloads.
 * Only for an organizer of the booking's organization (or an admin acting
 * through a grant for it); `organizationId` is the organization acted in.
 */
export async function emailInvoiceToCustomer(
  bookingId: string,
  invoiceId: string,
  organizationId: string | null,
): Promise<EmailInvoiceResult> {
  const translate = await getRequestTranslator('bookings.invoice');
  const refusal = await refuseUnlessAllowed({ bookingId, invoiceId, organizationId }, translate);
  if (refusal) {
    return refusal;
  }
  return emailInvoiceService({
    bookingId,
    invoiceId,
    renderPdf: renderInvoicePdfBuffer,
    translate,
  });
}

interface LegacyInvoiceMailInput extends InvoiceMailTarget {
  pdfBase64: string;
}

/** The legacy mail with a client-rendered PDF; the same organizer check applies. */
export async function emailInvoiceToCustomerLegacy(
  input: LegacyInvoiceMailInput,
): Promise<EmailInvoiceResult> {
  const translate = await getRequestTranslator('bookings.invoice');
  const refusal = await refuseUnlessAllowed(input, translate);
  if (refusal) {
    return refusal;
  }
  const { bookingId, invoiceId, pdfBase64 } = input;
  return emailInvoiceLegacyService({ bookingId, invoiceId, pdfBase64, translate });
}
