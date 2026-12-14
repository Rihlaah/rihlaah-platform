'use server';

import { getRequestTranslator } from '@/lib/i18n/server/translator';
import {
  emailInvoiceToCustomer as emailInvoiceService,
  emailInvoiceToCustomerLegacy as emailInvoiceLegacyService,
} from '@/lib/services/invoice/invoice-service';

export async function emailInvoiceToCustomer(
  bookingId: string,
  invoiceId: string,
  pdfBase64: string,
) {
  return emailInvoiceService({
    bookingId,
    invoiceId,
    pdfBase64,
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
