import { describe, expect, it } from 'vitest';

import { buildResultPageUrl } from '@/lib/services/booking/booking-result-urls';

describe('buildResultPageUrl (card #445)', () => {
  it('keeps the proof the booker arrived with', () => {
    const url = buildResultPageUrl(
      'cancel',
      { bookingId: 'bk-1', sessionId: 'cs_1', token: 'tok' },
      { host: null, orgSlug: null },
    );
    expect(url).toBe('/booking/cancel?booking_id=bk-1&session_id=cs_1&token=tok');
  });

  it('leaves out proof values that are absent', () => {
    const url = buildResultPageUrl('success', { bookingId: 'bk-1' }, { host: null, orgSlug: 'x' });
    expect(url).toBe('/booking/success?booking_id=bk-1');
  });
});
