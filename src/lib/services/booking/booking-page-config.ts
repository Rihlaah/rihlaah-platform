import { isBookableExtra } from '@/lib/booking-settings/booking-categories';
import { resolveTripTexts, type TripTextItem } from '@/lib/booking-settings/trip-text-items';
import { type PersonTypeConfig, resolvePersonTypes } from '@/lib/types/person-type';
import {
  filterMethodsForProcessor,
  type ProcessorMethodSettings,
} from '@/lib/utils/payment-provider-enablement';

import type { RoomTypeConfig } from './room-type-grouping';

// How the public booking page resolves its settings: the trip override wins,
// then the organization default, then a fallback. Moved out of
// PublicBookingPage.tsx unchanged (card #756) so the site API resolves the
// same values.

export interface ExtraConfig {
  /** Card #801: the upgrade hotel a Hotel-upgrade extra books. */
  trip_accommodation_id?: string | null;
  code?: string;
  id?: string;
  name?: string;
  [key: string]: unknown;
}

export interface OrgSettings {
  branding_background_color: string | null;
  branding_header_background_color: string | null;
  branding_logo_url: string | null;
  branding_secondary_color: string | null;
  branding_header_image_url: string | null;
  branding_text_color: string | null;
  branding_button_color: string | null;
  modal_config: unknown;
  longinfo_default: string | null;
  faq_default: unknown;
  persons_config: unknown;
  deposit_enabled_default: boolean | null;
  deposit_percentage_default: number | null;
  roomtypes_config: RoomTypeConfig[] | null;
  default_room_config: RoomTypeConfig[] | null;
  extras_config: ExtraConfig[] | null;
  payment_providers_default: Record<string, unknown> | null;
}

export interface TripSettings {
  modal_config_override: unknown;
  longinfo_override: string | null;
  faq: unknown;
  persons_config_override: unknown;
  deposit_enabled: boolean | null;
  deposit_percentage: number | null;
  roomtypes_config_override: RoomTypeConfig[] | null;
  extras_config_override: ExtraConfig[] | null;
  payment_providers: Record<string, unknown> | null;
  enable_booking_url: boolean | null;
  trip_is_bookable: boolean | null;
  is_sold_out: boolean | null;
}

export interface BrandingValues {
  backgroundColor: string;
  headerBackgroundColor: string;
  logoUrl: string | null;
  secondaryColor: string;
  headerImageUrl: string | null;
  textColor: string;
  buttonColor: string | null;
}

export interface ModalConfig {
  promotion_label?: string;
  text_field_1?: string;
  text_field_2?: string;
  text_field_3?: string;
  text_field_4?: string;
  text_field_5?: string;
  [key: string]: string | undefined;
}

export interface PaymentProviders {
  ideal?: boolean;
  bancontact?: boolean;
  creditcard?: boolean;
  cash?: boolean;
  [key: string]: boolean | undefined;
}

export interface BookingConfigValues {
  modalConfig: ModalConfig;
  /** Card #757: the labelled texts, the organisation's defaults merged per label with the trip's. */
  texts: TripTextItem[];
  longInfo: string | null;
  faq: unknown;
  personTypes: PersonTypeConfig[];
  depositEnabled: boolean;
  depositPercentage: number | null;
  paymentProviders: PaymentProviders;
  isSoldOut: boolean;
}

export function deduplicateExtras(extras: ExtraConfig[]): ExtraConfig[] {
  const seen = new Map<string, ExtraConfig>();
  return extras.filter((extra) => {
    const identifier = extra.code || extra.id || extra.name;
    if (!identifier || seen.has(identifier)) {
      return false;
    }
    seen.set(identifier, extra);
    return true;
  });
}

function validExtraOrder(extra: ExtraConfig): number | null {
  const order = typeof extra.order === 'string' ? Number(extra.order.trim() || NaN) : extra.order;
  return typeof order === 'number' && Number.isFinite(order) ? order : null;
}

/**
 * The organiser's order (the dashboard's "Order" column): ascending by numeric `order`, stable for
 * equal orders; extras without a valid order follow the numbered ones in array position (card #757).
 */
export function sortExtrasByOrder<T extends ExtraConfig>(extras: T[]): T[] {
  return extras
    .map((extra, position) => ({ extra, position, order: validExtraOrder(extra) }))
    .sort((left, right) => {
      if (left.order === null || right.order === null) {
        return (
          Number(left.order === null) - Number(right.order === null) ||
          left.position - right.position
        );
      }
      return left.order - right.order || left.position - right.position;
    })
    .map(({ extra }) => extra);
}

export const DEFAULT_BRANDING_VALUES: BrandingValues = {
  backgroundColor: '#f3f4f6',
  headerBackgroundColor: '#000000',
  secondaryColor: '#1a1a1a',
  textColor: '#000000',
  buttonColor: null,
  logoUrl: null,
  headerImageUrl: null,
};

export function resolveBrandingValues(orgSettings: OrgSettings | null): BrandingValues {
  if (!orgSettings) {
    return DEFAULT_BRANDING_VALUES;
  }
  return {
    backgroundColor: orgSettings.branding_background_color ?? '#f3f4f6',
    headerBackgroundColor: orgSettings.branding_header_background_color ?? '#000000',
    secondaryColor: orgSettings.branding_secondary_color ?? '#1a1a1a',
    textColor: orgSettings.branding_text_color ?? '#000000',
    buttonColor: orgSettings.branding_button_color ?? null,
    logoUrl: orgSettings.branding_logo_url ?? null,
    headerImageUrl: orgSettings.branding_header_image_url ?? null,
  };
}

export function resolveTripOrOrgValue<T>(
  tripValue: T | undefined | null,
  orgValue: T | undefined | null,
  fallback: T,
): T {
  return tripValue ?? orgValue ?? fallback;
}

export function resolveBookingContentConfig(
  tripSettings: TripSettings | null,
  orgSettings: OrgSettings | null,
) {
  return {
    modalConfig: resolveTripOrOrgValue<ModalConfig>(
      tripSettings?.modal_config_override as ModalConfig | null,
      orgSettings?.modal_config as ModalConfig | null,
      {},
    ),
    longInfo: resolveTripOrOrgValue(
      tripSettings?.longinfo_override,
      orgSettings?.longinfo_default,
      null,
    ),
    faq: resolveTripOrOrgValue(tripSettings?.faq, orgSettings?.faq_default, null),
    personTypes: resolvePersonTypes(
      tripSettings?.persons_config_override,
      orgSettings?.persons_config,
    ),
  };
}

// Card #307: an organization on Mollie only offers the methods Mollie has
// activated; filterMethodsForProcessor switches the others off.
export function resolveOfferedPaymentProviders(
  tripSettings: TripSettings | null,
  orgSettings: OrgSettings | null,
  processorSettings: ProcessorMethodSettings | null,
): PaymentProviders {
  const configured = resolveTripOrOrgValue<PaymentProviders>(
    tripSettings?.payment_providers as PaymentProviders,
    orgSettings?.payment_providers_default as PaymentProviders,
    {} as PaymentProviders,
  );
  return filterMethodsForProcessor(configured, processorSettings) ?? configured;
}

export function resolveBookingPaymentConfig(
  tripSettings: TripSettings | null,
  orgSettings: OrgSettings | null,
  processorSettings: ProcessorMethodSettings | null,
) {
  return {
    depositEnabled: resolveTripOrOrgValue(
      tripSettings?.deposit_enabled,
      orgSettings?.deposit_enabled_default,
      false,
    ),
    depositPercentage: resolveTripOrOrgValue(
      tripSettings?.deposit_percentage,
      orgSettings?.deposit_percentage_default,
      null,
    ),
    paymentProviders: resolveOfferedPaymentProviders(tripSettings, orgSettings, processorSettings),
    isSoldOut: tripSettings?.is_sold_out ?? false,
  };
}

export function resolveBookingConfigValues(
  tripSettings: TripSettings | null,
  orgSettings: OrgSettings | null,
  processorSettings: ProcessorMethodSettings | null,
): BookingConfigValues {
  return {
    ...resolveBookingContentConfig(tripSettings, orgSettings),
    ...resolveBookingPaymentConfig(tripSettings, orgSettings, processorSettings),
    texts: resolveTripTexts(orgSettings?.modal_config, tripSettings?.modal_config_override),
  };
}

export function resolveExtrasConfig(
  tripSettings: TripSettings | null,
  orgSettings: OrgSettings | null,
): ExtraConfig[] {
  const rawExtras = tripSettings?.extras_config_override ?? orgSettings?.extras_config ?? [];
  if (!Array.isArray(rawExtras)) {
    return [];
  }
  const bookable = (rawExtras as ExtraConfig[]).filter(isBookableExtra);
  return sortExtrasByOrder(deduplicateExtras(bookable));
}
