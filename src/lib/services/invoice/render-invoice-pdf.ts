import 'server-only';

import { loadInvoicePdfModel } from './invoice-pdf-model';
import { renderInvoicePdfBuffer } from './invoice-pdf-renderer';

export interface RenderedInvoicePdf {
  buffer: Buffer;
  filename: string;
}

/**
 * Server-side invoice / credit note PDF (card #649, decision D2). Built from
 * the frozen invoice snapshot, so the document never changes after issuing.
 * Filenames match the invoice mail: factuur-<number>.pdf / creditnota-<number>.pdf.
 */
export async function renderInvoicePdf(invoiceId: string): Promise<RenderedInvoicePdf> {
  const model = await loadInvoicePdfModel(invoiceId);
  const prefix = model.isCreditNote ? 'creditnota' : 'factuur';
  return {
    buffer: renderInvoicePdfBuffer(model),
    filename: `${prefix}-${model.invoiceNumber}.pdf`,
  };
}
