import { EXTRA_CATEGORY_OPTIONS } from '@/lib/booking-settings/booking-categories';
import * as OPTION_LIST_MODULE from '@/lib/i18n/option-labels';
import { SPOKEN_LANGUAGE_CODES } from '@/lib/spoken-languages';
import { CURATED_TIME_ZONES } from '@/lib/utils/time-zone/zone-options';

import { keysOf, matchesIn, positions, propertyValuesOf, topKeysOf, valuesOf } from './domains';
import { KEY_HELPERS } from './helper-keys';
import { exempt, type Exemption, type Lookup, lookup, under } from './registry';

// Card #703: the dynamic lookups of src/lib (services, helpers, utils).

const AMEND = 'src/lib/booking-amendment/amendment-copy.ts';
const REFUND_STATUS = 'src/lib/booking-refund/refund-status.ts';
const API_ERROR = 'src/lib/helpers/api-error.ts';
const BOOKING_CATEGORIES = 'src/lib/booking-settings/booking-categories.ts';
const API_ERROR_CODES = topKeysOf(API_ERROR, 'API_ERROR_CODES');
const MONTHS_IN_HIJRI_YEAR = 12;
const PRICE_SOURCES = keysOf(AMEND, 'PRICE_SOURCE_LABELS');
const DISCOUNT_REFUSALS = ['DISCOUNT_INVALID', 'DISCOUNT_EXPIRED', 'DISCOUNT_EXHAUSTED'];
const PERSON_CATEGORIES = ['adult', 'child', 'infant'];
const REFUND_METHODS = ['method.cash', 'method.stripe', 'method.mollie', 'method.online'];
const PAYMENT_DEADLINE_UNITS = ['dagen', 'uur', 'weken'];
const EXPORT_TEXT = 'src/lib/exports/export-text.ts';

const PERSON_TYPE_KEYS = PERSON_CATEGORIES.flatMap((category) =>
  ['name', 'description', 'singular'].map((part) => `${category}.${part}`),
);
const SITE_COMPLETION = 'src/lib/services/sites/complete-profile';
const MOBILE_ORGANIZER_RESPONSES = 'src/lib/services/mobile-organizer/responses.ts';

interface ListShape {
  group: string;
  slugs: Record<string, string>;
}

/** Every `OptionList` the module exports, as `group.slug` keys of the `options` namespace. */
function optionListKeys(): string[] {
  return Object.values(OPTION_LIST_MODULE)
    .filter(
      (value): value is ListShape =>
        typeof value === 'object' && value !== null && 'slugs' in value,
    )
    .flatMap((list) => Object.values(list.slugs).map((slug) => `${list.group}.${slug}`));
}

const APP_STATUS = 'src/lib/helpers/app-status.ts';
const ROOM_CHOICES = 'src/lib/services/booking/room-choices-service.ts';
const ROOM_LINKS = 'src/lib/services/booking/room-links-service.ts';

export const LIB_LOOKUPS: Lookup[] = [
  lookup(
    APP_STATUS,
    'translate(`status.${status}`)',
    under('status.', valuesOf(APP_STATUS, 'APP_STATUSES')),
    'pilgrims.appStatus',
  ),
  lookup(
    APP_STATUS,
    'translate(`reason.${reason}`)',
    under('reason.', valuesOf(APP_STATUS, 'NO_ACCESS_REASONS')),
    'pilgrims.appStatus',
  ),
  lookup(
    MOBILE_ORGANIZER_RESPONSES,
    'translate(refusal)',
    keysOf(MOBILE_ORGANIZER_RESPONSES, 'REFUSAL_CODES'),
    'organizerUsers.mobileOrganizers.errors',
  ),
  lookup(
    AMEND,
    'translate(`messages.${key}`)',
    [
      ...under('messages.', valuesOf(AMEND, 'SERVER_SENTENCE_KEYS')),
      ...under('messages.', propertyValuesOf(AMEND, 'REFUSAL_KEYS', 'value')),
    ],
    'bookings.amend',
  ),
  lookup(
    AMEND,
    'translate(`priceSource.${source}`)',
    under('priceSource.', PRICE_SOURCES),
    'bookings.amend',
  ),
  lookup(
    'src/lib/booking-refund/refund-text.ts',
    'translate(`messages.${key}`)',
    under('messages.', ['generic', 'unreachable', 'noOrganization', 'onlineExceeds']),
    'bookings.refund',
  ),
  lookup(REFUND_STATUS, 'dutch(refundMethodKey(row))', REFUND_METHODS, 'bookings.refund'),
  lookup(
    BOOKING_CATEGORIES,
    'translate(`extra.${category}`)',
    under(
      'extra.',
      EXTRA_CATEGORY_OPTIONS.map((option) => option.value),
    ),
    'trips.categories',
  ),
  lookup(
    BOOKING_CATEGORIES,
    'translate(`person.${category}`)',
    under('person.', PERSON_CATEGORIES),
    'trips.categories',
  ),
  lookup(
    BOOKING_CATEGORIES,
    'translate(match[1])',
    matchesIn([BOOKING_CATEGORIES], /\['[\w ]+', '(\w+)'\]/g),
    'trips.categories.backend',
  ),
  lookup(
    'src/lib/booking-settings/person-type-display.ts',
    'translate(`${person.category}.${name}`)',
    PERSON_TYPE_KEYS,
    'public.booking.personTypes',
  ),
  lookup(
    'src/lib/email/link-expiry.ts',
    'translate(`passportExpiry.${key}`)',
    under('passportExpiry.', ['whenDays', 'whenHours']),
    'email',
  ),
  lookup(
    'src/lib/email/payment-deadline.ts',
    'translate(`unitNames.${unit}`)',
    under('unitNames.', PAYMENT_DEADLINE_UNITS),
    'bookings.detail.reminder',
  ),
  lookup(
    'src/lib/email/payment-deadline.ts',
    'translate(`deadline.${DEADLINE_MESSAGE_KEY[match[2]]}`)',
    under('deadline.', ['hours', 'days', 'weeks']),
    'email',
  ),
  lookup(
    'src/lib/email/time-until-trip.ts',
    'translate(`timeUntilTrip.${countdown.unit}`)',
    under('timeUntilTrip.', ['days', 'weeks']),
    'email',
  ),
  lookup(EXPORT_TEXT, 'translate(key)', valuesOf(EXPORT_TEXT, 'KNOWN_KEYS'), 'bookings.exports'),
  lookup(
    EXPORT_TEXT,
    'dutchExportText(key)',
    valuesOf(EXPORT_TEXT, 'KNOWN_KEYS'),
    'bookings.exports',
  ),
  lookup(
    'src/lib/hajj-photo/nusuk-messages.ts',
    'translate(`nusuk.messages.${known.key}`)',
    under('nusuk.messages.', matchesIn(['src/lib/hajj-photo/nusuk-messages.ts'], /key: '(\w+)'/g)),
    'hajj.public',
  ),
  lookup(API_ERROR, 'translate(code)', API_ERROR_CODES, 'bookings.apiErrors'),
  lookup(
    ROOM_CHOICES,
    'translate(code)',
    [...valuesOf(ROOM_CHOICES, 'REFUSAL_CODES'), 'INTERNAL'],
    'bookings.detail.rooms.errors',
  ),
  lookup(
    ROOM_LINKS,
    'translate(code)',
    [...valuesOf(ROOM_LINKS, 'REFUSAL_CODES'), 'INTERNAL'],
    'bookings.detail.roomLinks.errors',
  ),
  lookup(
    'src/lib/helpers/room-removal-message.ts',
    'translate(key)',
    ['oneGuide', 'manyGuides'],
    'trips.rooms.removal',
  ),
  lookup(
    'src/lib/utils/hijri-date.ts',
    'translate(`hijri.months.${parts.month}`)',
    under('hijri.months.', positions(MONTHS_IN_HIJRI_YEAR)),
    'organization.dashboard',
  ),
  lookup(
    'src/lib/utils/booking-status-filter.ts',
    'translate(bookingStatusKey(status))',
    ['pending', 'confirmed', 'cancelled'].map((status) => KEY_HELPERS.bookingStatusKey(status)),
    'bookings',
  ),
  lookup(
    'src/lib/utils/payment-status-filter.ts',
    'translate(bookingRowPaymentStatusKey(status))',
    ['unpaid', 'deposit_paid', 'paid', 'overpaid', 'failed', 'refund_pending', 'refunded'].map(
      (status) => KEY_HELPERS.bookingRowPaymentStatusKey(status),
    ),
    'bookings',
  ),
  lookup(
    'src/lib/utils/payment-method-label.ts',
    'labels(PAYMENT_METHOD_KEYS[method])',
    valuesOf('src/lib/utils/payment-method-label.ts', 'PAYMENT_METHOD_KEYS'),
    'public.paymentMethods',
  ),
  lookup(
    'src/lib/utils/payment-method-label.ts',
    'labels(labelKey)',
    valuesOf('src/lib/utils/payment-method-label.ts', 'PAYMENT_METHOD_KEYS'),
    'public.paymentMethods',
  ),
  lookup(
    'src/lib/utils/payment-method-options.ts',
    'labels(labelKey)',
    matchesIn(['src/lib/utils/payment-method-options.ts'], /labelKey: '(\w+)'/g),
    'public.paymentMethods',
  ),
  lookup(
    'src/lib/utils/booking-result-language.ts',
    'translate(`paymentMethods.${key}`)',
    under(
      'paymentMethods.',
      valuesOf('src/lib/utils/payment-method-label.ts', 'PAYMENT_METHOD_KEYS'),
    ),
    'public',
  ),
  lookup(
    'src/lib/visa/visa-board-copy.ts',
    'translate(`columns.${id as BoardColumn}`)',
    under('columns.', valuesOf('src/lib/types/visa-board.ts', 'BOARD_COLUMNS')),
    'bookings.visa',
  ),
  lookup(
    'src/lib/visa/visa-error-text.ts',
    "translate(`rpcErrors.${error.code ?? 'generic'}`)",
    under('rpcErrors.', [
      ...valuesOf('src/lib/types/visa-board.ts', 'VISA_RPC_ERROR_CODES'),
      'generic',
    ]),
    'pilgrims.visas',
  ),
  lookup(
    'src/lib/visa/visa-error-text.ts',
    'translate(fallbackKey)',
    ['rpcErrors.generic'],
    'pilgrims.visas',
  ),
  lookup(
    'src/lib/services/booking/booking-error-mapper.ts',
    'translate(`bookings.apiErrors.${code}`)',
    under('bookings.apiErrors.', API_ERROR_CODES),
    '',
  ),
  lookup(
    'src/lib/services/booking/request-booking-errors.ts',
    'translate(`bookings.apiErrors.${key}`)',
    under('bookings.apiErrors.', API_ERROR_CODES),
    '',
  ),
  lookup(
    'src/lib/services/discount/discount-validation-orchestrator.ts',
    'translate(`bookings.apiErrors.${refusal}`)',
    under('bookings.apiErrors.', DISCOUNT_REFUSALS),
    '',
  ),
  lookup(
    'src/lib/services/booking/booking-error-mapper.ts',
    'translate(localized.key)',
    matchesIn(['src'], /\bkey:\s*'((?:public|bookings)\.[\w.]+)'/g),
    '',
  ),
  lookup(
    'src/lib/services/booking/booking-errors.ts',
    'dutchCatalog(message.key)',
    matchesIn(['src'], /\bkey:\s*'((?:public|bookings)\.[\w.]+)'/g),
    '',
  ),
  lookup(
    'src/lib/services/payment/payment-checkout-error.ts',
    'translate(knownKey)',
    valuesOf('src/lib/services/payment/payment-checkout-error.ts', 'CODE_TEXT_KEYS'),
    'public.pay.errors',
  ),
  lookup(
    'src/lib/services/booking/booking-payment-retry.ts',
    'dutchErrors(code)',
    ['unknown', 'updatePaymentMethod', 'startPayment', 'noCheckoutUrl'],
    'public.clientErrors',
  ),
  lookup(
    'src/lib/services/guide/guide-messages.ts',
    'translate(step)',
    valuesOf('src/lib/services/guide/guide-messages.ts', 'PROFILE_ERROR_STEPS'),
    'trips.guides.profileErrors',
  ),
  lookup(
    'src/lib/services/guide/guide-messages.ts',
    'DUTCH_PROFILE_ERRORS(step)',
    valuesOf('src/lib/services/guide/guide-messages.ts', 'PROFILE_ERROR_STEPS'),
    'trips.guides.profileErrors',
  ),
  lookup(
    'src/lib/services/guide/guide-profile-creator.ts',
    'profileErrorText(step)',
    valuesOf('src/lib/services/guide/guide-messages.ts', 'PROFILE_ERROR_STEPS'),
    'trips.guides.profileErrors',
  ),
  lookup(
    'src/lib/services/invoice/invoice-service.ts',
    'translate(sentKey)',
    ['sentCreditNote', 'sentInvoice'],
    'bookings.invoice',
  ),
  lookup(
    'src/lib/utils/time-zone/zone-options.ts',
    'translate(curatedPlaceKey(zone))',
    CURATED_TIME_ZONES.map((entry) => `places.${entry.zone.replaceAll('/', '_')}`),
    'trips.timeZone',
  ),
  lookup(
    'src/lib/i18n/option-labels.ts',
    'translate(`${list.group}.${slug}`)',
    optionListKeys(),
    'options',
  ),
  // The site API translates with the catalog root, so these keys carry their namespace.
  lookup(
    `${SITE_COMPLETION}/site-completion-options.ts`,
    'translate(`options.${key}`)',
    optionListKeys(),
    'options',
  ),
  lookup(
    `${SITE_COMPLETION}/site-completion-options.ts`,
    'translate(`pilgrims.spokenLanguages.names.${known}`)',
    [...SPOKEN_LANGUAGE_CODES],
    'pilgrims.spokenLanguages.names',
  ),
  lookup(
    `${SITE_COMPLETION}/site-completion-view.ts`,
    'translate(`public.booking.personTypes.${key}`)',
    PERSON_TYPE_KEYS,
    'public.booking.personTypes',
  ),
];

export const LIB_EXEMPTIONS: Exemption[] = [
  exempt(
    'src/lib/hajj-photo/rotate-source.ts',
    'translate(canvas.width / HALF)',
    'a number divided by two for the canvas, not a catalog key',
  ),
];
