import { bookingResultPathFor } from '@/lib/utils/booking-domain-utils';

// Links between the result pages (success <-> cancel) that keep the proof
// the booker arrived with (session_id / token / payment_id, card #396), on
// the same booking host path.

export interface ResultPageProof {
  bookingId: string;
  sessionId?: string;
  token?: string;
  paymentId?: string;
}

export interface ResultPageLocation {
  host: string | null;
  orgSlug: string | null | undefined;
}

function buildProofQuery(proof: ResultPageProof): string {
  const query = new URLSearchParams({ booking_id: proof.bookingId });
  const optional: Array<[string, string | undefined]> = [
    ['session_id', proof.sessionId],
    ['token', proof.token],
    ['payment_id', proof.paymentId],
  ];
  for (const [key, value] of optional) {
    if (value) {
      query.set(key, value);
    }
  }
  return query.toString();
}

export function buildResultPageUrl(
  page: 'success' | 'cancel',
  proof: ResultPageProof,
  location: ResultPageLocation,
): string {
  return `${bookingResultPathFor({ ...location, page })}?${buildProofQuery(proof)}`;
}
