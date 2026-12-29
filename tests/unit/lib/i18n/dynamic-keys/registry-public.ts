import { matchesIn, positions, propertyValuesOf, topKeysOf, unionOf, valuesOf } from './domains';
import { answersOf, KEY_HELPERS } from './helper-keys';
import { exempt, type Exemption, type Lookup, lookup, under } from './registry';

// Card #703: the dynamic lookups of the public booking flow, the booking-page helpers, the
// server message tables and the e-mails.

const FLOW = 'src/app/(public)/book/[orgSlug]/[tripSlug]';
const VALIDATION = `${FLOW}/bookingValidation.ts`;
const PAY_ERRORS = 'src/lib/services/payment/payment-checkout-error.ts';
const COMPLETE = 'src/app/booking/complete-profile';
const EXTRAS_ASSIGNMENT = 'src/lib/booking-extras/extras-assignment.ts';
const UPLOAD = 'src/lib/i18n/server/upload-messages.ts';
const API_ERROR = 'src/lib/helpers/api-error.ts';
const EMAILS = 'src/emails';
const DOCUMENT_TYPES = 'src/lib/passport-photo/document-types.ts';
const MOBILE_VIEW = 'src/components/booking/MobileBookingView.tsx';
const API_ERROR_CODES = topKeysOf(API_ERROR, 'API_ERROR_CODES');
const FEATURE_COUNT = 4;
const CHECKLIST_COUNT = 3;
const FEATURE_NUMBERS = positions(FEATURE_COUNT);
const levels = ['Urgent', 'Warning', 'Plain'];

export const PUBLIC_LOOKUPS: Lookup[] = [
  lookup(
    `${FLOW}/BookingSummary.tsx`,
    'translate(`hero.${key}`)',
    ['dateRange'].map((key) => `hero.${key}`),
    'public.booking',
  ),
  lookup(
    `${FLOW}/bookingPriceUtils.ts`,
    'translate(rule.kind)',
    ['fixed', 'discount'],
    'public.booking.priceRule',
  ),
  lookup(
    VALIDATION,
    'translate(key)',
    valuesOf(VALIDATION, 'HELPER_MESSAGE_KEYS'),
    'public.booking',
  ),
  lookup(
    VALIDATION,
    'translate(`form.fields.${rule.labelKey}`)',
    under('form.fields.', propertyValuesOf(VALIDATION, 'REQUIRED_FIELD_RULES', 'labelKey')),
    'public.booking',
  ),
  lookup(
    'src/app/(public)/booking/success/BookingSuccessPage.tsx',
    'translate(`${variant}Title`)',
    ['cashTitle', 'paidTitle'],
  ),
  lookup('src/app/(public)/booking/success/BookingSuccessPage.tsx', 'translate(`${variant}Body`)', [
    'cashBody',
    'paidBody',
  ]),
  lookup(
    'src/app/(public)/pay/[id]/PaymentClient.tsx',
    'translate(`errors.${key}`)',
    under('errors.', [...valuesOf(PAY_ERRORS, 'CODE_TEXT_KEYS'), 'fallback']),
    'public.pay',
  ),
  lookup(
    `${COMPLETE}/CompleteProfilePage.tsx`,
    'translate(`${kind}.title`)',
    under('', unionOf(`${COMPLETE}/CompleteProfilePage.tsx`, 'PageErrorKind'), '.title'),
    'public.completeProfile.page',
  ),
  lookup(
    `${COMPLETE}/CompleteProfilePage.tsx`,
    'translate(`${kind}.message`)',
    under('', unionOf(`${COMPLETE}/CompleteProfilePage.tsx`, 'PageErrorKind'), '.message'),
    'public.completeProfile.page',
  ),
  lookup(
    `${COMPLETE}/PassportCopyGuidelines.tsx`,
    'translate(itemKey)',
    valuesOf(`${COMPLETE}/PassportCopyGuidelines.tsx`, 'GUIDELINE_KEYS'),
  ),
  lookup(
    'src/components/booking/BasicCancelRetryForm.tsx',
    'clientErrors(error.code)',
    ['unknown', 'updatePaymentMethod', 'startPayment', 'noCheckoutUrl', 'generic'],
    'public.clientErrors',
  ),
  lookup(
    MOBILE_VIEW,
    'translate(labelKey)',
    matchesIn([MOBILE_VIEW], /'((?:form\.fields|mobile)\.\w+)'\]/g),
    'public.booking',
  ),
  lookup(
    'src/components/organizer/booking-amendment/AmendmentResult.tsx',
    'translateBookings(bookingRowPaymentStatusKey(result.paymentStatus))',
    answersOf(KEY_HELPERS.bookingRowPaymentStatusKey),
    'bookings',
  ),
  lookup(
    'src/app/dashboard/organisator/pelgrims/[id]/page.tsx',
    'translate(key)',
    under('detail.documentTypes.', valuesOf(DOCUMENT_TYPES, 'TYPE_SLUGS')),
    'pilgrims',
  ),
  lookup(
    EXTRAS_ASSIGNMENT,
    'translate(key)',
    ['autoAssignedSingle', 'autoAssignedEach'],
    'public.completeProfile.extras',
  ),
  lookup(
    'src/lib/booking-extras/extras-messages.ts',
    'translate(key)',
    [
      'saved',
      'errors.fallback',
      ...under('errors.', valuesOf(EXTRAS_ASSIGNMENT, 'EXTRAS_ERROR_CODES')),
    ],
    'pilgrims.bookingExtras',
  ),
  lookup(
    'src/lib/i18n/booking-messages.ts',
    'translate(key)',
    ['errors.loadBookingDetail', 'apiErrors.INTERNAL', ...under('apiErrors.', API_ERROR_CODES)],
    'bookings',
  ),
  lookup(UPLOAD, 'translate(key)', valuesOf(UPLOAD, 'UPLOAD_TEXT_KEYS'), ''),
  lookup(UPLOAD, 'dutch(candidate)', valuesOf(UPLOAD, 'UPLOAD_TEXT_KEYS'), ''),
  lookup(
    'src/lib/utils/payment-status-label.ts',
    'dutch(slug)',
    matchesIn(['src/lib/utils/payment-status-label.ts'], /badge\('(\w+)'/g),
    'bookings.detail.badges',
  ),
  // The e-mails: the translator is the `email` namespace of the language of the recipient.
  lookup(
    `${EMAILS}/AccountActivationEmail.tsx`,
    'translate(`accountActivation.${audience}Feature${number}`)',
    ['organizer', 'pilgrim'].flatMap((audience) =>
      FEATURE_NUMBERS.map((number) => `accountActivation.${audience}Feature${number}`),
    ),
    'email',
  ),
  lookup(
    `${EMAILS}/AccountActivationEmail.tsx`,
    'translate(`accountActivation.introNoTrip${suffix}`)',
    ['accountActivation.introNoTrip', 'accountActivation.introNoTripNoStore'],
    'email',
  ),
  lookup(
    `${EMAILS}/AccountActivationEmail.tsx`,
    'translate(`accountActivation.introTrip${suffix}`)',
    ['accountActivation.introTrip', 'accountActivation.introTripNoStore'],
    'email',
  ),
  lookup(
    `${EMAILS}/AccountActivationEmail.tsx`,
    'translate(standInKey(isOrganizer))',
    ['common.fallbackUserName', 'common.fallbackBookerName'],
    'email',
  ),
  lookup(
    `${EMAILS}/AccountActivationReminderEmail.tsx`,
    'translate(`activationReminder.${urgencyKey(daysUntilTrip)}`)',
    under('activationReminder.', ['today', 'tomorrow', 'days']),
    'email',
  ),
  lookup(
    `${EMAILS}/AccountActivationReminderEmail.tsx`,
    'translate(`activationReminder.why${number}`)',
    under('activationReminder.why', FEATURE_NUMBERS),
    'email',
  ),
  lookup(
    `${EMAILS}/BookingAmendmentEmail.tsx`,
    'translate(`bookingAmendment.${key}`)',
    under('bookingAmendment.', ['moneyRefund', 'moneyCredit']),
    'email',
  ),
  lookup(
    `${EMAILS}/InvoiceEmail.tsx`,
    'translate(key)',
    ['invoice.subjectCreditNote', 'invoice.subjectInvoice'],
    'email',
  ),
  ...['number', 'download', 'intro', 'pdfNote', 'vat', 'headerTitle'].map((name) =>
    lookup(
      `${EMAILS}/InvoiceEmail.tsx`,
      `translate(documentKey(isCreditNote, '${name}'))`,
      ['CreditNote', 'Invoice'].map((kind) => `invoice.${name}${kind}`),
      'email',
    ),
  ),
  lookup(
    `${EMAILS}/PassportExpiryEmail.tsx`,
    "translate(messageKey('subject', params.dependentName, params.variant))",
    passportExpiryKeys('subject', true),
    'email',
  ),
  lookup(
    `${EMAILS}/PassportExpiryEmail.tsx`,
    "translate(messageKey('preview', dependentName, variant))",
    passportExpiryKeys('preview', true),
    'email',
  ),
  lookup(
    `${EMAILS}/PassportExpiryEmail.tsx`,
    'translate(`passportExpiry.header${variantSuffix(variant)}`)',
    ['passportExpiry.headerReminder', 'passportExpiry.headerAlert'],
    'email',
  ),
  lookup(
    `${EMAILS}/PassportExpiryEmail.tsx`,
    'translate(key)',
    [
      ...passportExpiryKeys('intro', true),
      ...['closingNoLink', 'closingLink', 'rule'].flatMap((base) =>
        passportExpiryKeys(base, false),
      ),
    ],
    'email',
  ),
  ...['subject', 'header', 'urgency'].map((part) =>
    lookup(
      `${EMAILS}/ProfileCompletionReminderEmail.tsx`,
      `translate(\`profileReminder.${part}\${${part === 'subject' ? 'urgencyLevelOf(expiresInHours)' : 'level'}}\`)`,
      levels.map((level) => `profileReminder.${part}${level}`),
      'email',
    ),
  ),
  lookup(
    `${EMAILS}/ProfileCompletionReminderEmail.tsx`,
    'translate(`profileReminder.checklist${number}`)',
    under('profileReminder.checklist', positions(CHECKLIST_COUNT)),
    'email',
  ),
];

/** `passportExpiry.<base>[Dependent][Reminder|Alert]` as `messageKey` builds it. */
function passportExpiryKeys(base: string, hasVariant: boolean): string[] {
  return ['', 'Dependent'].flatMap((who) =>
    (hasVariant ? ['Reminder', 'Alert'] : ['']).map(
      (variant) => `passportExpiry.${base}${who}${variant}`,
    ),
  );
}

export const PUBLIC_EXEMPTIONS: Exemption[] = [
  exempt(
    'src/components/organizer/person-type/PersonTypeEditRow.tsx',
    'translateMessage(IATA_DEVIATION_WARNING)',
    'the booking-settings message hook: IATA_DEVIATION_WARNING is one of the known messages of registry-messages.ts',
  ),
  exempt(
    'src/lib/services/booking/creation/booking-rpc-caller.ts',
    'translateRpcError(error.message)',
    'a local function that answers Dutch sentences, not a catalog lookup',
  ),
  exempt(
    'src/lib/i18n/known-messages.ts',
    'dutchTranslate(key)',
    'the generic wrapper itself; every group it is called with is checked in registry-messages.ts',
  ),
  exempt(
    'src/lib/i18n/known-messages.ts',
    'translate(key)',
    'the generic wrapper itself; every group it is called with is checked in registry-messages.ts',
  ),
];
