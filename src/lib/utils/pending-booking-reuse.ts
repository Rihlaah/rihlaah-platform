// G28 F-12: Boeken first creates a `pending` booking, then starts the
// checkout for it. When the checkout fails the booking stays behind, so a
// retry from the same page reuses it for as long as the form values that
// went into it are unchanged; any change creates a new booking.
//
// UC-CHAOS-003: every create carries an idempotency key, one per set of form
// values. The attempt is remembered before the request is sent, so when the
// answer is lost the retry resends the same key and the server answers with
// the booking the first request made instead of making a second one.

export interface PendingBooking {
  bookingId: string | null;
  payloadKey: string;
  idempotencyKey: string;
}

interface CreateOrReuseInput<TPayload> {
  pendingRef: { current: PendingBooking | null };
  payload: TPayload;
  createBooking: (payload: TPayload, idempotencyKey: string) => Promise<string>;
  newKey?: () => string;
}

// The payload is built from the form in a fixed key order, so its JSON is a
// stable fingerprint of the booker data and the selection.
function payloadKeyOf(payload: unknown): string {
  return JSON.stringify(payload);
}

function attemptFor(
  previous: PendingBooking | null,
  payloadKey: string,
  newKey: () => string,
): PendingBooking {
  if (previous?.payloadKey === payloadKey) {
    return previous;
  }
  return { bookingId: null, payloadKey, idempotencyKey: newKey() };
}

export async function createOrReuseBooking<TPayload>({
  pendingRef,
  payload,
  createBooking,
  newKey = () => crypto.randomUUID(),
}: CreateOrReuseInput<TPayload>): Promise<string> {
  const attempt = attemptFor(pendingRef.current, payloadKeyOf(payload), newKey);
  pendingRef.current = attempt;
  if (attempt.bookingId) {
    return attempt.bookingId;
  }
  const bookingId = await createBooking(payload, attempt.idempotencyKey);
  pendingRef.current = { ...attempt, bookingId };
  return bookingId;
}
