'use server';

import { getRequestTranslator } from '@/lib/i18n/server/translator';
import {
  emailInvoiceToCustomer as emailInvoiceService,
  emailInvoiceToCustomerLegacy as emailInvoiceLegacyService,
} from '@/lib/services/invoice/invoice-service';
import { renderInvoicePdf } from '@/lib/services/invoice/render-invoice-pdf';

async function renderInvoicePdfBuffer(invoiceId: string): Promise<Buffer> {
  return (await renderInvoicePdf(invoiceId)).buffer;
}

/** Card #650: mails the server-rendered PDF, the same file the app downloads. */
export async function emailInvoiceToCustomer(bookingId: string, invoiceId: string) {
  return emailInvoiceService({
    bookingId,
    invoiceId,
    renderPdf: renderInvoicePdfBuffer,
    translate: await getRequestTranslator('bookings.invoice'),
  });
}

export async function emailInvoiceToCustomerLegacy(
  bookingId: string,
  invoiceId: string,
  pdfBase64: string,
) {
  return emailInvoiceLegacyService({
    bookingId,
    invoiceId,
    pdfBase64,
    translate: await getRequestTranslator('bookings.invoice'),
  });
}
