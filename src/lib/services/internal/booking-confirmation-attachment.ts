import { sendAlert } from '@/lib/monitoring/alert';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { BookingConfirmationAttachment } from '@/lib/email/booking-confirmation';

/**
 * Card #630: the organization's file (its travel guide) attached to the
 * booking confirmation email. Rows live in `email_attachments`, files in the
 * private `email-attachments` bucket; both are read with the service role.
 *
 * Resolving never throws: a failure only means the email goes out without
 * the attachment, and the caller reports it after the email is sent.
 */

const ATTACHMENT_TABLE = 'email_attachments';
const ATTACHMENT_BUCKET = 'email-attachments';
const BOOKING_CONFIRMATION_EMAIL_TYPE = 'booking_confirmation';
const PDF_CONTENT_TYPE = 'application/pdf';
const PDF_SIGNATURE = '%PDF-';
// Same limit as the bucket; Resend allows 40 MB per email after Base64.
export const MAX_ATTACHMENT_BYTES = 5_242_880; // 5 MB
const DOWNLOAD_TIMEOUT_MS = 10_000;
const HTTP_NOT_FOUND = '404';

export const ATTACHMENT_FAILED_EVENT_KEY = 'email.booking-confirmation.attachment-failed';

export type AttachmentFailureReason =
  'lookup_failed' | 'file_missing' | 'download_failed' | 'too_large' | 'not_pdf';

export type AttachmentResolution =
  | { status: 'none' }
  | { status: 'attached'; attachment: BookingConfirmationAttachment }
  | { status: 'failed'; reason: AttachmentFailureReason; storagePath?: string; detail?: string };

interface AttachmentRow {
  storage_path: string;
  file_name: string;
  content_type: string;
  size_bytes: number;
}

class AttachmentFailure extends Error {
  constructor(
    readonly reason: AttachmentFailureReason,
    detail: string,
  ) {
    super(detail);
  }
}

async function fetchAttachmentRow(organizationId: string): Promise<AttachmentRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from(ATTACHMENT_TABLE)
    .select('storage_path, file_name, content_type, size_bytes')
    .eq('organization_id', organizationId)
    .eq('email_type', BOOKING_CONFIRMATION_EMAIL_TYPE)
    .maybeSingle();
  if (error) {
    throw new AttachmentFailure('lookup_failed', String(error.message ?? error));
  }
  return (data as AttachmentRow | null) ?? null;
}

function assertRowAllowed(row: AttachmentRow): void {
  if (row.content_type !== PDF_CONTENT_TYPE) {
    throw new AttachmentFailure('not_pdf', `content_type ${row.content_type}`);
  }
  if (Number(row.size_bytes) > MAX_ATTACHMENT_BYTES) {
    throw new AttachmentFailure('too_large', `size_bytes ${row.size_bytes}`);
  }
}

function isMissingObjectError(error: { message?: string; statusCode?: string }): boolean {
  return error.statusCode === HTTP_NOT_FOUND || /not found/i.test(error.message ?? '');
}

async function withTimeout<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${milliseconds} ms`)), milliseconds);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function downloadFile(storagePath: string): Promise<Blob> {
  const download = getSupabaseAdmin().storage.from(ATTACHMENT_BUCKET).download(storagePath);
  const { data, error } = await withTimeout(download, DOWNLOAD_TIMEOUT_MS).catch(
    (thrown: unknown) => {
      throw new AttachmentFailure('download_failed', String(thrown));
    },
  );
  if (error) {
    const reason = isMissingObjectError(error) ? 'file_missing' : 'download_failed';
    throw new AttachmentFailure(reason, error.message);
  }
  if (!data) {
    throw new AttachmentFailure('file_missing', 'empty download');
  }
  return data;
}

async function readPdfContent(file: Blob): Promise<Buffer> {
  if (file.size > MAX_ATTACHMENT_BYTES) {
    throw new AttachmentFailure('too_large', `downloaded ${file.size} bytes`);
  }
  const content = Buffer.from(await file.arrayBuffer());
  if (content.subarray(0, PDF_SIGNATURE.length).toString('latin1') !== PDF_SIGNATURE) {
    throw new AttachmentFailure('not_pdf', `file type ${file.type || 'unknown'}`);
  }
  return content;
}

async function buildAttachment(row: AttachmentRow): Promise<BookingConfirmationAttachment> {
  assertRowAllowed(row);
  const content = await readPdfContent(await downloadFile(row.storage_path));
  return { filename: row.file_name, content, contentType: PDF_CONTENT_TYPE };
}

function toFailure(error: unknown, storagePath?: string): AttachmentResolution {
  if (error instanceof AttachmentFailure) {
    return { status: 'failed', reason: error.reason, storagePath, detail: error.message };
  }
  return { status: 'failed', reason: 'download_failed', storagePath, detail: String(error) };
}

/** Looks up and downloads the organization's confirmation attachment; never throws. */
export async function resolveBookingConfirmationAttachment(
  organizationId: string,
): Promise<AttachmentResolution> {
  let row: AttachmentRow | null = null;
  try {
    row = await fetchAttachmentRow(organizationId);
    if (!row) {
      return { status: 'none' };
    }
    return { status: 'attached', attachment: await buildAttachment(row) };
  } catch (error) {
    return toFailure(error, row?.storage_path);
  }
}

/** Raises the P3 alert for a failed attachment; a no-op for any other outcome. */
export async function reportAttachmentFailure(params: {
  resolution: AttachmentResolution;
  bookingId: string;
  organizationId: string;
}): Promise<void> {
  const { resolution, bookingId, organizationId } = params;
  if (resolution.status !== 'failed') {
    return;
  }
  await sendAlert({
    severity: 'P3',
    eventKey: ATTACHMENT_FAILED_EVENT_KEY,
    title: 'Booking confirmation sent without its attachment',
    message: `The attachment could not be added (${resolution.reason}); the email was sent without it.`,
    bookingId,
    organizationId,
    context: {
      reason: resolution.reason,
      storagePath: resolution.storagePath ?? null,
      detail: resolution.detail ?? null,
    },
  });
}
