import { afterEach, describe, expect, it, vi } from 'vitest';

import { BookingRefusalError } from '@/lib/services/booking/booking-errors';
import { toBookingError } from '@/lib/services/booking/booking-mollie-checkout';
import { MollieDisconnectedError, MollieNotReadyError } from '@/lib/services/payments/types';

// G28 U-10 / card #297: the pilgrim cannot act on "Mollie is nog niet
// gekoppeld"; the checkout answers PAYMENT_PROVIDER_NOT_CONNECTED, whose
// Dutch sentence tells them who to contact instead.
const NOT_CONNECTED_CODE = 'PAYMENT_PROVIDER_NOT_CONNECTED';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('toBookingError', () => {
  it.each([
    ['MOLLIE_NOT_CONNECTED', 'Mollie is nog niet gekoppeld voor deze organisatie.'],
    ['MOLLIE_CANNOT_RECEIVE_PAYMENTS', 'Het Mollie-account kan nog geen betalingen ontvangen.'],
    ['MOLLIE_NO_ACTIVE_METHOD', 'Er is nog geen betaalmethode geactiveerd bij Mollie.'],
  ])('maps %s to the pilgrim-facing message', (code, organiserMessage) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const mapped = toBookingError(new MollieNotReadyError(code, organiserMessage));

    expect(mapped).toBeInstanceOf(BookingRefusalError);
    expect((mapped as BookingRefusalError).code).toBe(NOT_CONNECTED_CODE);
    expect(JSON.stringify(warn.mock.calls)).toContain(code);
  });

  it('maps a broken Mollie connection to the pilgrim-facing message', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const mapped = toBookingError(new MollieDisconnectedError('revoked'));

    expect(mapped).toBeInstanceOf(BookingRefusalError);
    expect((mapped as BookingRefusalError).code).toBe(NOT_CONNECTED_CODE);
  });
});
