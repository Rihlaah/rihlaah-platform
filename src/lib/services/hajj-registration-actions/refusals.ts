// Card #770: why an organiser action on a Hajj registration is refused. The codes are the ones the
// database raises; each has one HTTP status and one message under `hajj.dashboard.api`.

export const HAJJ_REFUSALS = {
  REGISTRATION_NOT_FOUND: { status: 404, messageKey: 'registrationNotFound' },
  REGISTRATION_CONVERTED: { status: 409, messageKey: 'converted' },
  REGISTRATION_CLOSED: { status: 409, messageKey: 'closed' },
  HAJJ_MODULE_DISABLED: { status: 409, messageKey: 'moduleDisabled' },
  INVALID_STATUS_CHANGE: { status: 409, messageKey: 'invalidStatusChange' },
  DUPLICATE_PASSPORT: { status: 409, messageKey: 'duplicatePassport' },
  DUPLICATE_NUSUK_EMAIL: { status: 409, messageKey: 'duplicateNusukEmail' },
  INVALID_PAYLOAD: { status: 422, messageKey: 'invalidPayload' },
  PACKAGE_NOT_FOUND: { status: 422, messageKey: 'packageNotFound' },
  INVALID_ROOM_TYPE: { status: 422, messageKey: 'invalidRoomType' },
  INVALID_PERSON_TYPE: { status: 422, messageKey: 'invalidPersonType' },
  TOO_MANY_PERSONS: { status: 422, messageKey: 'tooManyPersons' },
  INVALID_PERSON_COUNT: { status: 422, messageKey: 'invalidPersonCount' },
  INVALID_DOCUMENT_PATH: { status: 422, messageKey: 'invalidDocument' },
  // Cards #772 and #773: the conversion and the removal of a traveller of a hajj trip.
  ALREADY_CONVERTED: { status: 409, messageKey: 'alreadyConverted' },
  REGISTRATION_INCOMPLETE: { status: 409, messageKey: 'incomplete' },
  HAJJ_PILGRIM_NOT_FOUND: { status: 404, messageKey: 'travellerNotFound' },
  REASON_REQUIRED: { status: 422, messageKey: 'reasonRequired' },
  HAJJ_PILGRIM_REMOVE_VIA_RPC: { status: 409, messageKey: 'removeViaHajj' },
  // Card #819: the database says `app_disabled` when the company's app is disabled.
  APP_DISABLED: { status: 409, messageKey: 'appDisabled' },
  // Not a code of the database: an archived trip keeps its pilgrims.
  TRIP_ARCHIVED: { status: 409, messageKey: 'tripArchived' },
  // Not a code of the database: the customer saved after the organiser loaded the form (card #770).
  CHANGED_BY_CUSTOMER: { status: 409, messageKey: 'changedByCustomer' },
  // Not a code of the database: the mail provider did not take the mail (card #769).
  MAIL_NOT_SENT: { status: 502, messageKey: 'mailNotSent' },
  // The same, for a customer whose earlier link the new token ended.
  MAIL_NOT_SENT_LINK_LOST: { status: 502, messageKey: 'mailNotSentLinkLost' },
} as const;

export type HajjRefusalCode = keyof typeof HAJJ_REFUSALS;

export function isHajjRefusalCode(value: unknown): value is HajjRefusalCode {
  return typeof value === 'string' && Object.hasOwn(HAJJ_REFUSALS, value);
}
