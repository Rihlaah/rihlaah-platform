/**
 * Card #650: the invoice page downloads and prints the server-rendered PDF
 * (GET /api/organizer/bookings/[bookingId]/invoices/[invoiceId]/pdf), the same
 * file the invoice mails attach.
 */

export interface InvoicePdfRequest {
  bookingId: string;
  invoiceId: string;
  /** Authorization (and X-Organization-Id) headers of the organizer session. */
  headers: Record<string, string>;
  /** Used when the response names no file. */
  fallbackFilename: string;
}

export interface InvoicePdfFile {
  blob: Blob;
  filename: string;
}

const FILENAME_PATTERN = /filename="([^"]+)"/;
const OBJECT_URL_LIFETIME_MS = 60_000;

export function invoicePdfUrl(bookingId: string, invoiceId: string): string {
  return `/api/organizer/bookings/${encodeURIComponent(bookingId)}/invoices/${encodeURIComponent(invoiceId)}/pdf`;
}

function filenameOf(response: Response, fallback: string): string {
  const disposition = response.headers?.get('content-disposition') ?? '';
  return FILENAME_PATTERN.exec(disposition)?.[1] ?? fallback;
}

export async function fetchInvoicePdf(request: InvoicePdfRequest): Promise<InvoicePdfFile> {
  const response = await fetch(invoicePdfUrl(request.bookingId, request.invoiceId), {
    headers: request.headers,
  });
  if (!response.ok) {
    throw new Error(`Invoice PDF request failed: ${response.status}`);
  }
  return { blob: await response.blob(), filename: filenameOf(response, request.fallbackFilename) };
}

function releaseLater(objectUrl: string): void {
  setTimeout(() => URL.revokeObjectURL(objectUrl), OBJECT_URL_LIFETIME_MS);
}

export function saveInvoicePdf(file: InvoicePdfFile): void {
  const objectUrl = URL.createObjectURL(file.blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = file.filename;
  link.click();
  releaseLater(objectUrl);
}

/** Opens the PDF in a new tab; the browser's PDF viewer prints it. */
export function openInvoicePdf(file: InvoicePdfFile): void {
  const objectUrl = URL.createObjectURL(file.blob);
  window.open(objectUrl, '_blank');
  releaseLater(objectUrl);
}
