import { sortExtrasByOrder } from '@/lib/services/booking/booking-page-config';
import {
  isBancontactEnabled,
  isCashEnabled,
  isCreditCardEnabled,
  isIdealEnabled,
  isOnlineEnabled,
  type PaymentProviders,
} from '@/lib/utils/payment-provider-enablement';

import { centsOf } from './site-money';

import type { ExtraConfig } from '@/lib/services/booking/booking-page-config';
import type { GroupedRoomType } from '@/lib/services/booking/room-type-grouping';
import type { PersonTypeConfig } from '@/lib/types/person-type';

// Card #756: what a site may book on GET /trips/{slug}: person types, room
// entries, extras and payment methods, mapped field by field from the values
// the booking page resolves.

export function toSitePersonType(personType: PersonTypeConfig) {
  const rule = personType.price_rule;
  return {
    name: personType.name,
    label_singular: personType.label_singular ?? null,
    description: personType.description ?? null,
    active: personType.active,
    category: personType.category ?? null,
    min_age: personType.min_age ?? null,
    max_age: personType.max_age ?? null,
    room_places: personType.room_places,
    price_rule: {
      kind: rule.kind,
      amount_cents: rule.kind === 'none' ? null : centsOf(rule.amount),
    },
  };
}

export function toSiteRoomType(roomType: GroupedRoomType) {
  return {
    room_type_count_id: roomType.id,
    name: roomType.room_type,
    price_per_person_cents: centsOf(roomType.price_per_person),
    places: roomType.places,
    description_1: roomType.description_1,
    description_2: roomType.description_2,
    description_3: roomType.description_3,
    image_url: roomType.image_url,
  };
}

interface RawExtra {
  code?: unknown;
  name?: unknown;
  description?: unknown;
  image_url?: unknown;
  text_field_1?: unknown;
  text_field_2?: unknown;
  text_field_3?: unknown;
  category?: unknown;
  price_type?: unknown;
  unit_price?: unknown;
  price_per_person?: unknown;
  max_quantity?: unknown;
  is_default_selected?: unknown;
  is_active?: unknown;
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

// The same reading booking create applies (parseRawExtraConfig): the code is
// `code`, else `name`; an inactive extra is not offered.
function toSiteExtra(raw: RawExtra) {
  const code = textOrNull(raw.code) ?? textOrNull(raw.name);
  if (!code || raw.is_active === false) {
    return null;
  }
  const unitPrice = raw.unit_price !== undefined ? raw.unit_price : raw.price_per_person;
  return {
    code,
    name: textOrNull(raw.name) ?? '',
    description: textOrNull(raw.description),
    image_url: textOrNull(raw.image_url),
    description_1: textOrNull(raw.text_field_1),
    description_2: textOrNull(raw.text_field_2),
    description_3: textOrNull(raw.text_field_3),
    category: textOrNull(raw.category),
    price_type:
      raw.price_type === 'per_booking' ? ('per_booking' as const) : ('per_person' as const),
    unit_price_cents: centsOf(unitPrice ?? 0),
    max_quantity:
      typeof raw.max_quantity === 'number' && raw.max_quantity > 0 ? raw.max_quantity : null,
    is_default_selected: raw.is_default_selected === true,
  };
}

export function toSiteExtras(extras: ExtraConfig[]) {
  return sortExtrasByOrder(extras)
    .map((extra) => toSiteExtra(extra as RawExtra))
    .filter((extra): extra is NonNullable<typeof extra> => extra !== null);
}

type SitePaymentMethod = 'online' | 'ideal' | 'bancontact' | 'creditcard' | 'cash';

const METHOD_CHECKS: [SitePaymentMethod, (providers: PaymentProviders) => boolean][] = [
  ['online', isOnlineEnabled],
  ['ideal', isIdealEnabled],
  ['bancontact', isBancontactEnabled],
  ['creditcard', isCreditCardEnabled],
  ['cash', isCashEnabled],
];

/** The payment_provider values a booking of this trip may send, as the page offers them. */
export function toSitePaymentMethods(providers: PaymentProviders): SitePaymentMethod[] {
  return METHOD_CHECKS.filter(([, isEnabled]) => isEnabled(providers)).map(([method]) => method);
}
