import { SPOKEN_LANGUAGE_CODES } from '@/lib/spoken-languages';

import { matchesIn, pairKeysOf, propertyValuesOf, unionOf, valuesOf } from './domains';
import { type Exemption, type Lookup, lookup, under } from './registry';

// Card #703: the dynamic lookups of src/components and src/hooks.

const C = 'src/components';
const TEMPLATE_TOOLBAR = `${C}/booking/TemplateVariableToolbar.tsx`;
const ACTIVITY_MODAL = `${C}/modals/ActivityEditModal.tsx`;
const NOTE_FIELDS = `${C}/modals/NoteFormFields.tsx`;
const REAUTH = `${C}/modals/ReauthDialog.tsx`;
const MOLLIE = `${C}/organizer/MollieConnectSection.tsx`;
const APP_ORGANIZERS = `${C}/organizer/mobile-organizers`;
const APP_ORGANIZER_DETAILS = `${APP_ORGANIZERS}/MobileOrganizerDetails.tsx`;
const ROOM_COUNT_MODE = `${C}/organizer/room-count-mode/RoomCountModeChoice.tsx`;
const CATEGORIES = 'trips.categories';
const STATE = 'src/lib/booking-amendment/amendment-wizard-state.ts';
const REFUND_STATUS_KEYS = ['status.done', 'status.inProgress', 'status.waiting', 'status.failed'];
const REFUND_METHODS = ['method.cash', 'method.stripe', 'method.mollie', 'method.online'];
const PERSON_CATEGORIES = ['adult', 'child', 'infant'];
const EXTRA_CATEGORIES = unionOf('src/lib/booking-settings/booking-categories.ts', 'ExtraCategory');

export const COMPONENT_LOOKUPS: Lookup[] = [
  lookup(
    ROOM_COUNT_MODE,
    'translate(label)',
    propertyValuesOf(ROOM_COUNT_MODE, 'OPTIONS', 'label'),
    'trips.rooms.countMode',
  ),
  lookup(
    ROOM_COUNT_MODE,
    'translate(selected.help)',
    propertyValuesOf(ROOM_COUNT_MODE, 'OPTIONS', 'help'),
    'trips.rooms.countMode',
  ),
  lookup(
    `${APP_ORGANIZERS}/AddMobileOrganizerForm.tsx`,
    'translate(field.name)',
    ['firstName', 'lastName', 'email'],
    'organizerUsers.mobileOrganizers',
  ),
  lookup(
    APP_ORGANIZER_DETAILS,
    'translate(STATUS_KEYS[person.status])',
    valuesOf(APP_ORGANIZER_DETAILS, 'STATUS_KEYS'),
    'organizerUsers.mobileOrganizers',
  ),
  lookup(
    'src/hooks/useMobileOrganizerActions.ts',
    'translate(question)',
    ['confirmSharedBlock', 'confirmSharedUnblock'],
    'organizerUsers.mobileOrganizers',
  ),
  lookup(
    `${C}/organizer/booking-settings/TripTextItemsEditor.tsx`,
    'translate(`errors.${problem}`)',
    under('errors.', unionOf('src/lib/booking-settings/trip-text-items.ts', 'TextItemsProblem')),
  ),
  lookup(
    TEMPLATE_TOOLBAR,
    'translate(`${variable}.label`)',
    under('', valuesOf(TEMPLATE_TOOLBAR, 'TEMPLATE_VARIABLES'), '.label'),
  ),
  lookup(
    TEMPLATE_TOOLBAR,
    'translate(`${variable}.description`)',
    under('', valuesOf(TEMPLATE_TOOLBAR, 'TEMPLATE_VARIABLES'), '.description'),
  ),
  lookup(`${C}/hajj/seasons/HajjSeasonPublishPanel.tsx`, 'statusLabels(status)', [
    'draft',
    'published',
    'archived',
  ]),
  lookup(
    ACTIVITY_MODAL,
    'translate(`targets.${value}`)',
    under('targets.', valuesOf(ACTIVITY_MODAL, 'BASE_DOELGROEP_VALUES')),
    'trips.activity',
  ),
  lookup(
    ACTIVITY_MODAL,
    'translate(`types.${type}`)',
    under('types.', valuesOf(ACTIVITY_MODAL, 'ACTIVITY_TYPES')),
  ),
  lookup(
    ACTIVITY_MODAL,
    'translate(`responseTypes.${type}`)',
    under('responseTypes.', valuesOf(ACTIVITY_MODAL, 'REACTIE_TYPES')),
  ),
  lookup(
    `${C}/modals/BookingImportModal.tsx`,
    'translate(`status.${shownStatus(report)}`)',
    under('status.', ['dry_run', 'succeeded', 'partial', 'failed']),
  ),
  lookup(
    `${C}/modals/BookingImportModal.tsx`,
    'translate(`status.${status}`)',
    under('status.', ['dry_run', 'succeeded', 'partial', 'failed']),
  ),
  lookup(
    `${C}/modals/BookingImportModal.tsx`,
    "translate(dryRun ? 'submitPreview' : 'submitImport')",
    ['submitPreview', 'submitImport'],
    'bookings.list.import',
  ),
  lookup(
    NOTE_FIELDS,
    'translate(`reason.${entry[1]}`)',
    under('reason.', pairKeysOf(NOTE_FIELDS, 'CONTACT_REASON_OPTIONS')),
    'bookings.notes',
  ),
  lookup(
    NOTE_FIELDS,
    'translate(`method.${key}`)',
    under('method.', pairKeysOf(NOTE_FIELDS, 'CONTACT_METHOD_OPTIONS')),
  ),
  lookup(
    NOTE_FIELDS,
    'translate(`reason.${key}`)',
    under('reason.', pairKeysOf(NOTE_FIELDS, 'CONTACT_REASON_OPTIONS')),
  ),
  ...['instruction', 'notice', 'submitLabel'].map((field) =>
    lookup(REAUTH, `translate(ACTION_COPY[action].${field})`, [
      ...matchesIn([REAUTH], new RegExp(`${field}: '([\\w.]+)'`, 'g')),
      ...matchesIn([REAUTH], /DOCUMENT_WINDOW_NOTICE_KEY = '([\w.]+)'/g),
    ]),
  ),
  lookup(`${C}/organizer/FlightZoneField.tsx`, 'translate(`flight.${end}Label`)', [
    'flight.departureLabel',
    'flight.arrivalLabel',
  ]),
  lookup(MOLLIE, 'translate(STATUS_KEYS[state])', valuesOf(MOLLIE, 'STATUS_KEYS')),
  lookup(
    MOLLIE,
    'translate(`methods.${id}`)',
    under('methods.', matchesIn(['src/lib'], /MOLLIE_METHOD_LABELS[^]*?id: '(\w+)'/g)),
  ),
  lookup(
    MOLLIE,
    'translate(`badge.${tone}`)',
    under('badge.', unionOf('src/lib/utils/mollie-connect-state.ts', 'MethodBadgeTone')),
  ),
  lookup(
    `${C}/organizer/booking-amendment/AmendmentResult.tsx`,
    'translate(onlineKey)',
    ['result.refundOnlinePending', 'result.refundOnline'],
    'bookings.amend',
  ),
  lookup(
    `${C}/organizer/booking-amendment/BookingAmendmentWizard.tsx`,
    'translate(`steps.${step}`)',
    under('steps.', valuesOf(STATE, 'WIZARD_STEPS')),
    'bookings.amend',
  ),
  lookup(
    `${C}/organizer/booking-amendment/CreditChoice.tsx`,
    'translate(`credit.${type}`)',
    under('credit.', ['full', 'partial', 'none', 'keep']),
    'bookings.amend',
  ),
  lookup(
    `${C}/organizer/booking-refund/RefundCreditResultPanel.tsx`,
    'translate(onlineKey)',
    ['result.onlinePending', 'result.online'],
    'bookings.refund',
  ),
  lookup(
    `${C}/organizer/booking-refund/RefundList.tsx`,
    'translate(info.labelKey)',
    REFUND_STATUS_KEYS,
    'bookings.refund',
  ),
  lookup(
    `${C}/organizer/booking-refund/RefundList.tsx`,
    'translate(refundMethodKey(row))',
    REFUND_METHODS,
    'bookings.refund',
  ),
  lookup(
    `${C}/organizer/booking-settings/ExtraCategorySelect.tsx`,
    'translate(`extra.${option.value}`)',
    under('extra.', EXTRA_CATEGORIES),
    CATEGORIES,
  ),
  lookup(
    `${C}/organizer/exports/AirlineNamelistModal.tsx`,
    "translate(flight.flight_type === 'heen' ? 'namelist.outbound' : 'namelist.inbound')",
    ['namelist.outbound', 'namelist.inbound'],
    'bookings.exports',
  ),
  lookup(
    `${C}/organizer/exports/ExportConfirmFooter.tsx`,
    "translate(hasWarnings ? 'footer.exportAnyway' : 'footer.export')",
    ['footer.exportAnyway', 'footer.export'],
    'bookings.exports',
  ),
  lookup(
    `${C}/organizer/exports/RoomListEntryCard.tsx`,
    'translate(`roomList.format.${format}`)',
    under('roomList.format.', ['pdf', 'hotel_xml']),
    'bookings.exports',
  ),
  lookup(
    `${C}/organizer/person-type/PersonTypeEditRow.tsx`,
    'translate(`person.${option.value}`)',
    under('person.', PERSON_CATEGORIES),
    CATEGORIES,
  ),
  lookup(
    `${C}/organizer/person-type/PersonTypeEditRow.tsx`,
    'translate(`priceKind.${value}`)',
    under('priceKind.', ['none', 'fixed', 'discount']),
    CATEGORIES,
  ),
  lookup(
    `${C}/organizer/person-type/PersonTypeReadRow.tsx`,
    'translate(`priceRule.${rule.kind}`)',
    under('priceRule.', ['fixed', 'discount']),
    CATEGORIES,
  ),
  lookup(
    `${C}/passport-photo/PassportPhotoGuidelines.tsx`,
    'translate(key)',
    valuesOf(`${C}/passport-photo/PassportPhotoGuidelines.tsx`, 'GUIDELINE_KEYS'),
  ),
  lookup(
    `${C}/pilgrim/MailLogSection.tsx`,
    'translate(column)',
    valuesOf(`${C}/pilgrim/MailLogSection.tsx`, 'MAIL_LOG_COLUMNS'),
  ),
  lookup(
    `${C}/ui/TripSchedule.tsx`,
    'translate(column)',
    valuesOf(`${C}/ui/TripSchedule.tsx`, 'ACTIVITY_TABLE_COLUMNS').filter(Boolean),
  ),
  lookup(`${C}/public/ReturnPoller.tsx`, 'translate(contactMessageKey(contact))', [
    'questionsEmailAndPhone',
    'questionsEmail',
    'questionsPhone',
  ]),
  lookup('src/hooks/useGuideOptionLabels.ts', 'options(keys[value])', [
    ...valuesOf('src/hooks/useGuideOptionLabels.ts', 'LANGUAGE_KEYS'),
    ...valuesOf('src/hooks/useGuideOptionLabels.ts', 'RELATION_KEYS'),
    ...valuesOf('src/hooks/useGuideOptionLabels.ts', 'VISA_KEYS'),
    ...valuesOf('src/hooks/useGuideOptionLabels.ts', 'GENDER_KEYS'),
  ]),
  // Card #735: one name per spoken-language code (the master list is imported, not retyped).
  lookup('src/hooks/useSpokenLanguageNames.ts', 'translate(code)', [...SPOKEN_LANGUAGE_CODES]),
];

export const COMPONENT_EXEMPTIONS: Exemption[] = [];
