import { STAFF_ROLES } from '@/lib/types/staff';
import { ORGANIZATION_LABEL_NAMESPACE } from '@/lib/utils/organization-labels';

import { matchesIn, unionOf, valuesOf } from './domains';
import { answersOf, KEY_HELPERS } from './helper-keys';
import { type Exemption, type Lookup, lookup, under } from './registry';

// Card #703: the dynamic lookups of the organizer dashboard pages.

const D = 'src/app/dashboard/organisator';
const GUIDE_PAGE = `${D}/medewerkers/[guideId]/page.tsx`;
const STAFF_PAGE = `${D}/medewerkers/page.tsx`;
const STAFF_ROLE_FIELD = 'src/components/organizer/staff/StaffRoleField.tsx';
const STAFF_ROLE_OPTION = 'src/components/organizer/staff/StaffRoleOption.tsx';
const BOOKING_PAGE = `${D}/boekingen/[id]/page.tsx`;
const ANALYTICS = `${D}/boekingen/analytics/page.tsx`;
const SETTINGS = `${D}/boekingen/instellingen/page.tsx`;
const PILGRIM_PAGE = `${D}/pelgrims/[id]/page.tsx`;
const TRIP_PAGE = `${D}/reizen/[id]/page.tsx`;
const ROOM_EDITS = `${D}/reizen/[id]/kamerindeling/[accommodationId]/stay/use-room-edits.ts`;
const NEW_TRIP = `${D}/reizen/nieuw`;
const NEW_TRIP_STEPS = `${NEW_TRIP}/domain/step-problem.ts`;
const BOARD_TYPES = 'src/lib/types/visa-board.ts';
const BOARD_COLUMNS = valuesOf(BOARD_TYPES, 'BOARD_COLUMNS');
const TRIP_STATUSES = ['planned', 'on_trip', 'archived'];
const TEXT_ITEMS_PROBLEMS = unionOf(
  'src/lib/booking-settings/trip-text-items.ts',
  'TextItemsProblem',
);
const helper = (name: string): string[] => answersOf(KEY_HELPERS[name]);

const ACCESS_FIELDS = 'src/components/app-access/AppAccessFields.tsx';
const TRIP_ACCESS_ROW = 'src/components/app-access/TripAppAccessRow.tsx';

export const DASHBOARD_LOOKUPS: Lookup[] = [
  lookup(
    ROOM_EDITS,
    'translateErrors(errorKey)',
    unionOf(ROOM_EDITS, 'ErrorKey'),
    'trips.rooms.errors',
  ),
  lookup(
    ACCESS_FIELDS,
    'translate(`mode.${mode as AppAccessMode}`)',
    under('mode.', valuesOf(TRIP_ACCESS_ROW, 'TRIP_MODES')),
    'trips.settings.appAccess',
  ),
  lookup(
    SETTINGS,
    'textItemsTranslate(`errors.${textsProblem}`)',
    under('errors.', TEXT_ITEMS_PROBLEMS),
  ),
  lookup(
    TRIP_PAGE,
    'translate(`bookingSettings.textItems.errors.${textsProblem}`)',
    under('bookingSettings.textItems.errors.', TEXT_ITEMS_PROBLEMS),
  ),
  lookup(
    STAFF_PAGE,
    'translateStaff(`roles.${role}`)',
    under('roles.', [...STAFF_ROLES]),
    'trips.guides.staff',
  ),
  lookup(
    STAFF_ROLE_FIELD,
    'translate(`roles.${value}`)',
    under('roles.', [...STAFF_ROLES]),
    'trips.guides.staff',
  ),
  lookup(
    STAFF_ROLE_OPTION,
    'translate(`roles.${role}`)',
    under('roles.', [...STAFF_ROLES]),
    'trips.guides.staff',
  ),
  lookup(
    STAFF_ROLE_OPTION,
    'translate(`roleDescriptions.${role}`)',
    under('roleDescriptions.', [...STAFF_ROLES]),
    'trips.guides.staff',
  ),
  lookup(
    'src/app/api/guides/[id]/travel-companion/route.ts',
    'translate(error.messageKey)',
    matchesIn(
      ['src/lib/services/guide/guide-to-companion-service.ts'],
      /code: '[A-Z_]+', messageKey: '(\w+)'/g,
    ),
    'trips.guides.serverMessages',
  ),
  lookup(
    GUIDE_PAGE,
    "translate(TRAVEL_STATUS_KEYS[status] ?? 'travelStatus.unknown')",
    [...valuesOf(GUIDE_PAGE, 'TRAVEL_STATUS_KEYS'), 'travelStatus.unknown'],
    'trips.guides.detail',
  ),
  lookup(
    GUIDE_PAGE,
    'translate(`sections.${sectionName}`)',
    under('sections.', matchesIn([GUIDE_PAGE], /sectionName="(\w+)"/g)),
    'trips.guides.detail',
  ),
  lookup(
    GUIDE_PAGE,
    'translate(`documents.types.${value}`)',
    under('documents.types.', valuesOf(GUIDE_PAGE, 'GUIDE_DOCUMENT_TYPES')),
    'trips.guides.detail',
  ),
  lookup(
    GUIDE_PAGE,
    'translate(key)',
    valuesOf(GUIDE_PAGE, 'ACCESS_STATUS_KEYS'),
    'trips.guides.detail',
  ),
  lookup(
    BOOKING_PAGE,
    'translate(labelKey)',
    under(
      'detail.badges.',
      matchesIn(['src/lib/utils/payment-status-label.ts'], /badge\('(\w+)'/g),
    ),
    'bookings',
  ),
  lookup(
    BOOKING_PAGE,
    'translate(paymentTypeKey(payment.payment_type))',
    helper('paymentTypeKey'),
    'bookings',
  ),
  lookup(
    BOOKING_PAGE,
    'translate(paymentMethodKey(payment.payment_provider))',
    helper('paymentMethodKey'),
    'bookings',
  ),
  lookup(
    BOOKING_PAGE,
    'translate(bookingRowPaymentStatusKey(booking.payment_status))',
    helper('bookingRowPaymentStatusKey'),
    'bookings',
  ),
  lookup(
    BOOKING_PAGE,
    'translate(`options.${slug}`)',
    under('options.', matchesIn([BOOKING_PAGE], /slug: '(\w+)'/g)),
    'bookings.detail.reminder',
  ),
  lookup(
    ANALYTICS,
    'translate(`funnel.${step.id}`)',
    under('funnel.', matchesIn([ANALYTICS], /\{\s*id: '(\w+)'/g)),
    'bookings.analytics',
  ),
  lookup(
    ANALYTICS,
    'translate(`heatmap.short.${day}`)',
    under('heatmap.short.', valuesOf(ANALYTICS, 'WEEKDAY_KEYS')),
    'bookings.analytics',
  ),
  lookup(
    ANALYTICS,
    'translate(`heatmap.long.${WEEKDAY_KEYS[dayIndex]}`)',
    under('heatmap.long.', valuesOf(ANALYTICS, 'WEEKDAY_KEYS')),
    'bookings.analytics',
  ),
  lookup(
    ANALYTICS,
    'translate(config.labelKey)',
    matchesIn([ANALYTICS], /labelKey: '([\w.]+)'/g),
    'bookings.analytics',
  ),
  lookup(
    ANALYTICS,
    'translate(`time.${insight.key}.label`)',
    ['fast', 'medium', 'slow'].map((key) => `time.${key}.label`),
    'bookings.analytics',
  ),
  lookup(
    ANALYTICS,
    'translate(`time.${insight.key}.desc`)',
    ['fast', 'medium', 'slow'].map((key) => `time.${key}.desc`),
    'bookings.analytics',
  ),
  lookup(
    SETTINGS,
    'translate(PAYMENT_METHOD_LABEL_KEYS[method])',
    valuesOf(SETTINGS, 'PAYMENT_METHOD_LABEL_KEYS'),
    'bookings.settings',
  ),
  lookup(
    `${D}/boekingen/kortingscodes/page.tsx`,
    "translate(code.discount_scope === 'per_pax' ? 'perPerson' : 'inTotal')",
    ['perPerson', 'inTotal'],
    'bookings.discounts',
  ),
  lookup(
    `${D}/boekingen/overzicht/page.tsx`,
    'translate(bookingRowPaymentStatusKey(status))',
    helper('bookingRowPaymentStatusKey'),
    'bookings',
  ),
  lookup(
    `${D}/boekingen/overzicht/page.tsx`,
    'translate(bookingStatusKey(status))',
    helper('bookingStatusKey'),
    'bookings',
  ),
  lookup(
    `${D}/feedback/page.tsx`,
    'translate(`categories.${key}`)',
    under('categories.', [
      'organization',
      'communicatie',
      'begeleiding',
      'reisschema',
      'accommodatie',
      'transport',
      'religieuze_begeleiding',
    ]),
    'pilgrims.feedback',
  ),
  lookup(
    `${D}/meldingen/page.tsx`,
    'translate(`categories.${category}`)',
    under('categories.', valuesOf('src/lib/utils/alert-category-filter.ts', 'VALID_CATEGORIES')),
    'trips.notifications',
  ),
  ...['supportLevelKey', 'stripeConnectErrorKey', 'mollieConnectReasonKey'].map((name) => {
    const calls: Record<string, string> = {
      supportLevelKey: 'translate(supportLevelKey(subscriptionPlan.email_support))',
      stripeConnectErrorKey: 'translate(stripeConnectErrorKey(stripeError))',
      mollieConnectReasonKey: "translate(mollieConnectReasonKey(searchParams.get('reason')))",
    };
    const namespace = name === 'supportLevelKey' ? ORGANIZATION_LABEL_NAMESPACE : 'organization';
    return lookup(`${D}/mijn-organisatie/page.tsx`, calls[name], helper(name), namespace);
  }),
  lookup(
    `${D}/pelgrims/[id]/PilgrimVisaTripStatusBlock.tsx`,
    'translate(`column.${row.board_column}`)',
    under('column.', BOARD_COLUMNS),
    'pilgrims.visas',
  ),
  lookup(
    PILGRIM_PAGE,
    'translate(`travelStatus.${status}`)',
    under('travelStatus.', valuesOf(PILGRIM_PAGE, 'TRAVEL_STATUSES')),
    'pilgrims.detail',
  ),
  lookup(
    PILGRIM_PAGE,
    'translate(detailStatusKey(status))',
    helper('detailStatusKey'),
    'pilgrims.detail',
  ),
  lookup(
    PILGRIM_PAGE,
    'translateOrganization(entityStatusKey(status))',
    helper('entityStatusKey'),
    ORGANIZATION_LABEL_NAMESPACE,
  ),
  lookup(
    `${D}/pelgrims/page.tsx`,
    'translate(mapPersonTypeLabelToDependentLabel(personTypeLabel))',
    ['Baby', 'Kind', 'Afhankelijke'],
    'pilgrims.dependent',
  ),
  lookup(
    `${D}/reizen/[id]/groepen/[groupId]/page.tsx`,
    'translate(key)',
    matchesIn(
      [`${D}/reizen/[id]/groepen/[groupId]/page.tsx`],
      /describeValue\(\s*\{ translate, isolate \},\s*'([\w.]+)'/g,
    ),
    'trips.groupDetail',
  ),
  lookup(
    TRIP_PAGE,
    'translate(`transport.types.${key}`)',
    under('transport.types.', valuesOf(TRIP_PAGE, 'TRANSPORT_TYPE_KEYS')),
    'trips.detail',
  ),
  lookup(
    TRIP_PAGE,
    'translate(`bookingSettings.paymentMethods.${PAYMENT_METHOD_LABEL_KEYS[method]}`)',
    under('bookingSettings.paymentMethods.', valuesOf(TRIP_PAGE, 'PAYMENT_METHOD_LABEL_KEYS')),
    'trips.detail',
  ),
  lookup(
    TRIP_PAGE,
    'translateUpgradeHotel(`errors.${refusal}`)',
    ['errors.otherTrip', 'errors.nested'],
    'trips.upgradeHotel',
  ),
  lookup(TRIP_PAGE, 'translateStatus(status)', TRIP_STATUSES, 'trips.status'),
  lookup(
    'src/components/hajj/trips/HajjTripsTable.tsx',
    'translate(status)',
    TRIP_STATUSES,
    'trips.status',
  ),
  lookup(`${D}/reizen/page.tsx`, 'translateStatus(status)', TRIP_STATUSES, 'trips.status'),
  lookup(
    `${D}/reizen/[id]/kamerindeling/[accommodationId]/stay/staff-room-dialog.tsx`,
    'translate(key)',
    ['withRoom', 'withRoomElsewhere'],
    'trips.rooms.stay.staffDialog',
  ),
  lookup(
    `${NEW_TRIP}/WizardStepper.tsx`,
    'translate(`steps.${step}`)',
    under('steps.', valuesOf(NEW_TRIP_STEPS, 'WIZARD_STEPS')),
    'trips.create',
  ),
  lookup(
    `${NEW_TRIP}/WizardFooter.tsx`,
    'translate(NEXT_LABELS[step])',
    valuesOf(`${NEW_TRIP}/WizardFooter.tsx`, 'NEXT_LABELS'),
    'trips.create',
  ),
  lookup(
    `${NEW_TRIP}/hooks/use-step-navigation.ts`,
    'translate(found.problem)',
    unionOf(NEW_TRIP_STEPS, 'StepProblem'),
    'trips.create.problems',
  ),
  lookup(
    `${NEW_TRIP}/flights/LookupMessage.tsx`,
    'translate(message.key)',
    ['needNumberAndDate', 'lookupFailed'],
    'trips.create.flights',
  ),
  lookup(
    `${NEW_TRIP}/start/CopyTripCard.tsx`,
    'translate(failure)',
    ['chooseTripAndDate', 'copyFailed'],
    'trips.create.start',
  ),
  lookup(
    `${NEW_TRIP}/schedule/ScheduleRow.tsx`,
    'translate(`kinds.${row.kind}`)',
    under('kinds.', ['flight', 'bus', 'train', 'hotel']),
    'trips.create.schedule',
  ),
  lookup(
    `${NEW_TRIP}/schedule/schedule-text.ts`,
    'translate(text.key)',
    ['landing', 'toHotel', 'checkIn', 'checkOut', 'toStation', 'toAirport'],
    'trips.create.schedule.texts',
  ),
  lookup(
    `${D}/visumbord/TripSectionHeader.tsx`,
    "translate(isExpanded ? 'trip.collapse' : 'trip.expand')",
    ['trip.collapse', 'trip.expand'],
    'bookings.visa',
  ),
  lookup(
    `${D}/visumbord/VisaCardMenu.tsx`,
    'translate(`menu.${column}`)',
    under('menu.', BOARD_COLUMNS),
    'bookings.visa',
  ),
  lookup(
    `${D}/visumbord/VisaColumn.tsx`,
    'translate(`columns.${column}`)',
    under('columns.', BOARD_COLUMNS),
    'bookings.visa',
  ),
  lookup(
    `${D}/visumbord/use-visa-board-actions.ts`,
    'translate(`columns.${target}`)',
    under('columns.', BOARD_COLUMNS),
    'bookings.visa',
  ),
];

export const DASHBOARD_EXEMPTIONS: Exemption[] = [];
