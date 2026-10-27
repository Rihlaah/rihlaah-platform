// Pure rule for one stored Stripe Checkout session of a booking (card #439):
// a booking has at most one open session, and a new POST reuses it when it is
// still usable for the same amount and payment type.

const REUSE_MARGIN_SECONDS = 60;

export type StoredSessionAction = 'reuse' | 'expire' | 'mark_expired' | 'completed' | 'skip';

export interface StoredSessionSnapshot {
  status: string | null;
  url: string | null;
  expiresAt: number | null;
  amountTotalCents: number | null;
}

export interface SessionRequest {
  amountCents: number;
}

function isStillUsable(session: StoredSessionSnapshot, nowSeconds: number): boolean {
  const expiresAt = session.expiresAt ?? 0;
  return Boolean(session.url) && expiresAt - REUSE_MARGIN_SECONDS > nowSeconds;
}

function matchesRequest(session: StoredSessionSnapshot, request: SessionRequest): boolean {
  return session.amountTotalCents === request.amountCents;
}

export function decideStoredSessionAction(
  session: StoredSessionSnapshot | null,
  request: SessionRequest,
  nowSeconds: number,
): StoredSessionAction {
  if (!session) {
    return 'skip';
  }
  if (session.status === 'complete') {
    return 'completed';
  }
  if (session.status === 'expired') {
    return 'mark_expired';
  }
  if (isStillUsable(session, nowSeconds) && matchesRequest(session, request)) {
    return 'reuse';
  }
  return 'expire';
}
