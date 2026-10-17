import { afterEach, describe, expect, it, vi } from 'vitest';

import { BookingValidationError } from '@/lib/services/booking/booking-errors';
import { toBookingError } from '@/lib/services/booking/booking-mollie-checkout';
import { MollieDisconnectedError, MollieNotReadyError } from '@/lib/services/payments/types';

// G28 U-10: the pilgrim cannot act on "Mollie is nog niet gekoppeld"; the
// checkout answers with a sentence that tells them who to contact instead.
const PILGRIM_MESSAGE =
  'Online betalen is op dit moment niet mogelijk. Neem contact op met de reisorganisatie.';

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

    expect(mapped).toBeInstanceOf(BookingValidationError);
    expect((mapped as Error).message).toBe(PILGRIM_MESSAGE);
    expect(JSON.stringify(warn.mock.calls)).toContain(code);
  });

  it('maps a broken Mollie connection to the pilgrim-facing message', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const mapped = toBookingError(new MollieDisconnectedError('revoked'));

    expect(mapped).toBeInstanceOf(BookingValidationError);
    expect((mapped as Error).message).toBe(PILGRIM_MESSAGE);
  });
});
