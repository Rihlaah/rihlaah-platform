'use server';

import {
  emailInvoiceToCustomer as emailInvoiceService,
  emailInvoiceToCustomerLegacy as emailInvoiceLegacyService,
} from '@/lib/services/invoice/invoice-service';

export async function emailInvoiceToCustomer(
  bookingId: string,
  invoiceId: string,
  pdfBase64: string,
) {
  return emailInvoiceService({ bookingId, invoiceId, pdfBase64 });
}

export async function emailInvoiceToCustomerLegacy(
  bookingId: string,
  invoiceId: string,
  pdfBase64: string,
) {
  return emailInvoiceLegacyService({ bookingId, invoiceId, pdfBase64 });
}
