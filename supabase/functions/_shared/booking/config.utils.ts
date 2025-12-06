// Booking Module - Configuration Utilities
// Helpers for merging organization and trip booking settings

/**
 * Merged booking settings output structure
 */
export interface BookingSettingsMerged {
  personsConfig: unknown;
  roomtypesConfig: unknown;
  extrasConfig: unknown;
  depositEnabled: boolean;
  depositPercentage: number | null;
  paymentProviders: unknown;
  longInfo: string | null;
  faq: unknown;
  branding: {
    logoUrl: string | null;
    headerImageUrl: string | null;
    primaryColor: string | null;
    secondaryColor: string | null;
    backgroundColor: string | null;
    headerBackgroundColor: string | null;
    buttonColor: string | null;
  };
  flags: {
    enableBookingUrl: boolean;
    tripIsBookable: boolean;
    isSoldOut: boolean;
  };
}

/**
 * Merge organization booking settings with trip overrides
 * Trip overrides take precedence over organization defaults
 * 
 * @param organisationSettings - Full row from organization_booking_settings
 * @param tripSettings - Full row from trip_booking_settings
 * @returns Merged booking settings
 */
export function mergeBookingSettings(
  organisationSettings: any,
  tripSettings: any,
): BookingSettingsMerged {
  // 2.1 personsConfig: trip override OR org default
  const personsConfig =
    tripSettings.persons_config_override ??
    organisationSettings.persons_config;

  // 2.2 roomtypesConfig: trip override OR org default
  const roomtypesConfig =
    tripSettings.roomtypes_config_override ??
    organisationSettings.roomtypes_config;

  // 2.3 extrasConfig: trip override OR org default
  const extrasConfig =
    tripSettings.extras_config_override ??
    organisationSettings.extras_config;

  // 2.4 depositEnabled: trip override OR org default OR false
  const depositEnabled =
    tripSettings.deposit_enabled ??
    organisationSettings.deposit_enabled_default ??
    false;

  // 2.5 depositPercentage: trip override OR org default OR null
  const depositPercentage =
    tripSettings.deposit_percentage ??
    organisationSettings.deposit_percentage_default ??
    null;

  // 2.6 paymentProviders: trip override OR org default OR empty array
  const paymentProviders =
    tripSettings.payment_providers ??
    organisationSettings.payment_providers_default ??
    [];

  // 2.7 longInfo: trip override OR org default OR null
  const longInfo =
    tripSettings.longinfo_override ??
    organisationSettings.longinfo_default ??
    null;

  // 2.8 faq: trip override OR org default OR empty array
  const faq =
    tripSettings.faq ??
    organisationSettings.faq_default ??
    [];

  // 2.9 branding: ALWAYS from organisationSettings only (no trip overrides)
  const branding = {
    logoUrl: organisationSettings.branding_logo_url ?? null,
    headerImageUrl: organisationSettings.branding_header_image_url ?? null,
    primaryColor: organisationSettings.branding_primary_color ?? null,
    secondaryColor: organisationSettings.branding_secondary_color ?? null,
    backgroundColor: organisationSettings.branding_background_color ?? null,
    headerBackgroundColor: organisationSettings.branding_header_background_color ?? null,
    buttonColor: organisationSettings.branding_button_color ?? null,
  };

  // 2.10 flags: ALWAYS from tripSettings directly
  const flags = {
    enableBookingUrl: tripSettings.enable_booking_url ?? false,
    tripIsBookable: tripSettings.trip_is_bookable ?? true,
    isSoldOut: tripSettings.is_sold_out ?? false,
  };

  return {
    personsConfig,
    roomtypesConfig,
    extrasConfig,
    depositEnabled,
    depositPercentage,
    paymentProviders,
    longInfo,
    faq,
    branding,
    flags,
  };
}

/**
 * Get applicable extras config
 * Returns trip override if exists, otherwise org default
 */
export function getApplicableExtrasConfig(
  orgExtrasConfig: any,
  tripExtrasOverride: any,
): any {
  // TODO: Implement extras config resolution
  throw new Error("Not implemented yet");
}

/**
 * Get applicable deposit settings
 * Returns trip override if exists, otherwise org default
 */
export function getApplicableDepositSettings(
  orgDepositEnabled: boolean,
  orgDepositPercentage: number | null,
  tripDepositEnabled: boolean | null,
  tripDepositPercentage: number | null,
): { enabled: boolean; percentage: number | null } {
  // TODO: Implement deposit settings resolution
  throw new Error("Not implemented yet");
}

