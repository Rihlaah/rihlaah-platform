// G28 F-12: Boeken first creates a `pending` booking, then starts the
// checkout for it. When the checkout fails the booking stays behind, so a
// retry from the same page reuses it for as long as the form values that
// went into it are unchanged; any change creates a new booking.

export interface PendingBooking {
  bookingId: string;
  payloadKey: string;
}

interface CreateOrReuseInput<TPayload> {
  pending: PendingBooking | null;
  payload: TPayload;
  createBooking: (payload: TPayload) => Promise<string>;
}

// The payload is built from the form in a fixed key order, so its JSON is a
// stable fingerprint of the booker data and the selection.
function payloadKeyOf(payload: unknown): string {
  return JSON.stringify(payload);
}

export async function createOrReuseBooking<TPayload>({
  pending,
  payload,
  createBooking,
}: CreateOrReuseInput<TPayload>): Promise<PendingBooking> {
  const payloadKey = payloadKeyOf(payload);
  if (pending?.payloadKey === payloadKey) {
    return pending;
  }
  return { bookingId: await createBooking(payload), payloadKey };
}
