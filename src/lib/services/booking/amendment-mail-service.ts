import { sendBrandedBookingAmendmentEmail } from '@/lib/email';
import { resolveEmailLanguage } from '@/lib/email/recipient-language';
import { sendAlert } from '@/lib/monitoring/alert';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import {
  InternalEmailError,
  InternalNotFoundError,
} from '@/lib/services/internal/internal-service-errors';
import { renderInvoicePdf } from '@/lib/services/invoice/render-invoice-pdf';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { diffAmendmentSnapshots } from './amendment/amendment-snapshot-diff';
import { buildAmendmentCompletionBlock, buildAmendmentMoneyBlock } from './amendment-mail-blocks';
import { fetchBookingForMail, resolveCurrentMainBooker } from './amendment-mail-recipient';
import { fetchBookingBalance } from './booking-balance-service';
import { completeProfileLink } from './complete-profile-link';

import type { AmendmentSnapshot } from './amendment/amendment-snapshot-diff';
import type { AmendmentMailInput } from './amendment-mail-input';
import type { AmendmentAttachment } from '@/lib/email/booking-amendment';

interface AmendmentRow {
  before_snapshot: AmendmentSnapshot | null;
  after_snapshot: AmendmentSnapshot | null;
  result: Record<string, unknown> | null;
}

async function fetchAmendment(input: AmendmentMailInput): Promise<AmendmentRow> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_amendments')
    .select('before_snapshot, after_snapshot, result')
    .eq('id', input.amendmentId)
    .eq('booking_id', input.bookingId)
    .maybeSingle();
  if (error || !data) {
    throw new InternalNotFoundError('Wijziging niet gevonden');
  }
  const row = data as unknown as AmendmentRow;
  if (!row.before_snapshot || !row.after_snapshot) {
    throw new InternalNotFoundError('Wijziging heeft geen momentopname');
  }
  return row;
}

function readInvoiceIds(result: AmendmentRow['result']): string[] {
  return [result?.invoice_id, result?.credit_note_id].filter(
    (id): id is string => typeof id === 'string' && id.length > 0,
  );
}

async function renderAttachment(
  invoiceId: string,
  bookingId: string,
): Promise<AmendmentAttachment | null> {
  try {
    const { buffer, filename } = await renderInvoicePdf(invoiceId);
    return { filename, content: buffer };
  } catch (error: unknown) {
    await sendAlert({
      severity: 'P3',
      eventKey: 'api.internal.send-booking-amendment.pdf-failed',
      title: 'Invoice PDF for the amendment mail could not be generated',
      message: error instanceof Error ? error.message : undefined,
      bookingId,
      context: { invoiceId },
    });
    return null;
  }
}

async function buildAttachments(
  result: AmendmentRow['result'],
  bookingId: string,
): Promise<AmendmentAttachment[]> {
  const rendered = await Promise.all(
    readInvoiceIds(result).map((invoiceId) => renderAttachment(invoiceId, bookingId)),
  );
  return rendered.filter((attachment): attachment is AmendmentAttachment => attachment !== null);
}

async function completionUrlOf(
  input: AmendmentMailInput,
  organizationId: string,
): Promise<string | null> {
  return input.completionToken
    ? completeProfileLink({ organizationId, token: input.completionToken })
    : null;
}

/**
 * Mails the current main booker what an amendment changed (Was -> Is nu), what is
 * still to pay or comes back, the new invoice + credit note as PDFs, and the link
 * to fill in the details of added / replaced persons. A PDF failure never blocks it.
 */
export async function sendBookingAmendmentEmail(
  input: AmendmentMailInput,
): Promise<{ message: string }> {
  const [booking, amendment, balance] = await Promise.all([
    fetchBookingForMail(input.bookingId),
    fetchAmendment(input),
    fetchBookingBalance(input.bookingId),
  ]);
  const { before_snapshot: before, after_snapshot: after } = amendment as {
    before_snapshot: AmendmentSnapshot;
    after_snapshot: AmendmentSnapshot;
  };
  const recipient = resolveCurrentMainBooker(booking, after.pilgrims ?? []);
  const [{ branding }, attachments, completionUrl] = await Promise.all([
    getOrganizationBranding(booking.organization_id),
    buildAttachments(amendment.result, booking.id),
    completionUrlOf(input, booking.organization_id),
  ]);

  // Card #703: the diff is written in the language of the recipient.
  const language = await resolveEmailLanguage({
    organizationId: booking.organization_id,
    email: recipient.email,
  });
  const emailResult = await sendBrandedBookingAmendmentEmail({
    to: recipient.email,
    customerName: recipient.customerName,
    bookingId: booking.id,
    bookingNumber: after.booking?.booking_number ?? booking.booking_number,
    diff: diffAmendmentSnapshots(before, after, language),
    money: buildAmendmentMoneyBlock({ input, balance }),
    completion: buildAmendmentCompletionBlock({
      url: completionUrl,
      after,
      result: amendment.result,
    }),
    attachments,
    branding,
    organizationId: booking.organization_id,
    language,
  });
  if (!emailResult.success || emailResult.data?.error) {
    throw new InternalEmailError('Kon de e-mail niet versturen', emailResult.error);
  }
  return { message: `Wijzigingsmail gestuurd naar ${recipient.email}` };
}
