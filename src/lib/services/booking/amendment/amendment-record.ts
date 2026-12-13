import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { AmendmentDataError } from './amendment-errors';

import type { AmendmentCreditChoice, AmendmentRequest } from './amendment-request.schema';

export interface AmendmentRecordInput {
  id: string;
  bookingId: string;
  organizationId: string;
  request: AmendmentRequest;
  oldTotal: number;
  newTotal: number;
  creditChoice: AmendmentCreditChoice;
  sendPaymentLink: boolean;
  createdByAuthUserId: string;
}

/**
 * Inserts the audit row with status 'applying'. The backend (booking-amend) owns every
 * later change of the row (snapshots, balance_after, status, error, applied_at).
 */
export async function insertApplyingAmendment(input: AmendmentRecordInput): Promise<void> {
  const { error } = await getSupabaseAdmin().from('booking_amendments').insert({
    id: input.id,
    booking_id: input.bookingId,
    organization_id: input.organizationId,
    status: 'applying',
    changes: input.request,
    old_total: input.oldTotal,
    new_total: input.newTotal,
    credit_choice: input.creditChoice,
    send_payment_link: input.sendPaymentLink,
    created_by_auth_user_id: input.createdByAuthUserId,
  });
  if (error) {
    throw new AmendmentDataError(`booking_amendments insert failed: ${error.code ?? 'unknown'}`);
  }
}
