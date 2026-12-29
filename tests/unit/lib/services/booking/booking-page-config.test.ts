import { describe, expect, it } from 'vitest';

import {
  type OrgSettings,
  resolveBookingConfigValues,
  resolveBrandingValues,
  resolveExtrasConfig,
  type TripSettings,
} from '@/lib/services/booking/booking-page-config';

// Moved out of PublicBookingPage.tsx unchanged (card #756): trip override,
// then organization default, then fallback.

function orgSettings(overrides: Partial<OrgSettings> = {}): OrgSettings {
  return {
    branding_background_color: null,
    branding_header_background_color: null,
    branding_logo_url: 'https://img.test/logo.png',
    branding_secondary_color: null,
    branding_header_image_url: null,
    branding_text_color: null,
    branding_button_color: '#123456',
    modal_config: { promotion_label: 'Org' },
    longinfo_default: 'org info',
    faq_default: [{ q: 'org' }],
    persons_config: null,
    deposit_enabled_default: true,
    deposit_percentage_default: 30,
    roomtypes_config: null,
    default_room_config: null,
    extras_config: [
      { code: 'visa', name: 'Visum' },
      { code: 'visa', name: 'Dup' },
    ],
    payment_providers_default: { ideal: true, cash: true },
    ...overrides,
  };
}

function tripSettings(overrides: Partial<TripSettings> = {}): TripSettings {
  return {
    modal_config_override: null,
    longinfo_override: null,
    faq: null,
    persons_config_override: null,
    deposit_enabled: null,
    deposit_percentage: null,
    roomtypes_config_override: null,
    extras_config_override: null,
    payment_providers: null,
    enable_booking_url: true,
    trip_is_bookable: true,
    is_sold_out: true,
    ...overrides,
  };
}

const TRIP_DEPOSIT_PERCENTAGE = 50;

describe('resolveBookingConfigValues', () => {
  it('takes the trip override over the organization default', () => {
    const values = resolveBookingConfigValues(
      tripSettings({ deposit_percentage: TRIP_DEPOSIT_PERCENTAGE, longinfo_override: 'trip info' }),
      orgSettings(),
      null,
    );

    expect(values.depositEnabled).toBe(true);
    expect(values.depositPercentage).toBe(TRIP_DEPOSIT_PERCENTAGE);
    expect(values.longInfo).toBe('trip info');
    expect(values.modalConfig).toEqual({ promotion_label: 'Org' });
    expect(values.isSoldOut).toBe(true);
    expect(values.paymentProviders).toEqual({ ideal: true, cash: true });
  });
});

describe('resolveExtrasConfig', () => {
  it('drops duplicate extras by code', () => {
    expect(resolveExtrasConfig(tripSettings(), orgSettings())).toEqual([
      { code: 'visa', name: 'Visum' },
    ]);
  });

  it("lists the extras in the organiser's order (card #757)", () => {
    const extras = [
      { code: 'diner', order: 1 },
      { code: 'bagage', order: 4 },
      { code: 'babybed', order: 2 },
    ];
    const result = resolveExtrasConfig(
      { ...tripSettings(), extras_config_override: extras },
      orgSettings(),
    );
    expect(result.map((extra) => extra.code)).toEqual(['diner', 'babybed', 'bagage']);
  });
});

describe('resolveBrandingValues', () => {
  it('fills the defaults around the configured colours', () => {
    expect(resolveBrandingValues(orgSettings())).toMatchObject({
      logoUrl: 'https://img.test/logo.png',
      buttonColor: '#123456',
      backgroundColor: '#f3f4f6',
    });
  });
});
