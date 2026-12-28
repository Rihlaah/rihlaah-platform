import { describe, expect, it, vi } from 'vitest';

import { resolveExtrasConfig } from '@/lib/services/booking/booking-page-config';
import { rawExtrasConfigFromSettings } from '@/lib/services/booking/creation/booking-settings';

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({}) }));

const template = { name: 'Hotel-upgrade', category: 'hotel_upgrade', price_per_person: 600 };
const linked = { ...template, name: 'Upgrade The Address', trip_accommodation_id: 'address' };
const dinner = { name: 'Diner', category: 'dinner' };

describe('an upgrade template without a hotel is not bookable (card #801)', () => {
  it('is left out of the booking page', () => {
    const extras = resolveExtrasConfig(null, {
      extras_config: [template, dinner],
    } as never);

    expect(extras.map((extra) => extra.name)).toEqual(['Diner']);
  });

  it('is left out of the server configuration', () => {
    const extras = rawExtrasConfigFromSettings({
      trip: { extras_config_override: [template, linked] },
      organization: null,
    } as never);

    expect(extras).toEqual([linked]);
  });
});
