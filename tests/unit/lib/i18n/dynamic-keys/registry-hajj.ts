import {
  keysOf,
  literalKeysIn,
  matchesIn,
  numberOf,
  positions,
  propertyValuesOf,
  unionOf,
  valuesOf,
} from './domains';
import { exempt, type Exemption, type Lookup, lookup, under } from './registry';
import { HAJJ_POTENTIAL_LOOKUPS } from './registry-hajj-potentials';
import { HAJJ_MAIL_LOOKUPS, HAJJ_REGISTRATION_LOOKUPS } from './registry-hajj-registrations';

// Card #703: the dynamic lookups of the Hajj dashboard, seasons, analytics and public page.

const CSV = 'src/lib/services/hajj-export/hajj-registrations-csv.ts';
const DOCUMENT_ADD = 'src/lib/services/hajj-document-add/add-document-responses.ts';
const API_RESPONSES = 'src/lib/services/hajj-registration/hajj-api-responses.ts';
const DEFAULT_CONTENT = 'src/lib/services/hajj/default-season-content.ts';
const DEFAULT_STEPS = 'src/lib/services/hajj/default-season-steps.ts';
const STATUS_RULES = 'src/lib/services/hajj-dashboard/registration-status.ts';
/** The statuses as shown: the stored ones and the two that are derived. */
const csvStatuses = () =>
  under('status.', [...valuesOf(STATUS_RULES, 'HAJJ_REGISTRATION_STATUSES'), 'waiting', 'ready']);
const STATUS_REASON = 'src/lib/services/hajj-dashboard/status-reason.ts';
const ACTION_RESPONSES = 'src/lib/services/hajj-registration-actions/responses.ts';
const REFUSAL_CODES = 'src/lib/services/hajj-registration-actions/refusals.ts';
const SEASON_HTTP = 'src/lib/services/hajj-seasons/hajj-season-http.ts';
const PACKAGE_SCHEMA = 'src/lib/validations/hajj-package.schema.ts';
const CONVERSION_TYPES = 'src/lib/services/hajj-conversion/conversion-types.ts';
const PACKAGE_BODY = 'src/lib/services/hajj-package/package-body.ts';
const PACKAGE_SAVE_SCHEMA = 'src/lib/validations/hajj-package-save.schema.ts';
const HAJJ_PUBLIC_UI = ['src/components/hajj', 'src/app/(public)/hajj'];
// Card #768: the `copy` of the package page reads below hajj.public.package.
const PACKAGE_PAGE_UI = 'src/components/hajj/package';
const CELEBRITY_PACKAGE_UI = 'src/components/hajj/package-celebrity';

export const HAJJ_LOOKUPS: Lookup[] = [
  lookup(
    PACKAGE_BODY,
    'translate(`package.validation.${key}`)',
    under('package.validation.', literalKeysIn(PACKAGE_SAVE_SCHEMA)),
    'hajj.public',
  ),
  ...HAJJ_MAIL_LOOKUPS,
  ...HAJJ_REGISTRATION_LOOKUPS,
  ...HAJJ_POTENTIAL_LOOKUPS,
  lookup('src/components/hajj/registration-edit/HajjContactSections.tsx', 'translate(section)', [
    'contact',
    'address',
    'emergency',
  ]),
  lookup(
    'src/components/hajj/registration-edit/HajjContactSections.tsx',
    'translate(`fields.${name}`)',
    under('fields.', [
      'firstName',
      'lastName',
      'email',
      'phone',
      'street',
      'houseNumber',
      'postalCode',
      'city',
      'countryCode',
      'name',
      'relationship',
    ]),
  ),
  lookup(
    'src/components/hajj/registration-edit/HajjTravellerFields.tsx',
    'translate(`fields.${name}`)',
    under(
      'fields.',
      valuesOf('src/components/hajj/registration-edit/HajjTravellerFields.tsx', 'TEXT_FIELDS'),
    ),
  ),
  lookup(
    'src/components/hajj/registration-edit/HajjTravellerFields.tsx',
    'translate(`gender.${value}`)',
    under(
      'gender.',
      valuesOf('src/components/hajj/registration-edit/HajjTravellerFields.tsx', 'GENDERS'),
    ),
  ),
  lookup(
    'src/components/hajj/registration-edit/HajjTravellerFields.tsx',
    'translate(`personType.${value}`)',
    under(
      'personType.',
      valuesOf('src/components/hajj/registration-edit/HajjTravellerFields.tsx', 'PERSON_TYPES'),
    ),
  ),
  lookup(
    'src/components/hajj/registration-edit/HajjTravellerFields.tsx',
    'translate(`relationship.${value}`)',
    under(
      'relationship.',
      valuesOf('src/components/hajj/registration-edit/HajjTravellerFields.tsx', 'RELATIONSHIPS'),
    ),
  ),
  lookup(
    'src/components/hajj/registration-edit/HajjPackageSection.tsx',
    'translate(type)',
    valuesOf('src/lib/validations/hajj-package.schema.ts', 'HAJJ_ROOM_TYPES'),
  ),
  lookup(
    'src/components/hajj/registration-edit/HajjRegistrationEditor.tsx',
    "translate(outcome.state === 'saving' ? 'saving' : 'save')",
    ['saving', 'save'],
  ),
  lookup(
    'src/components/hajj/registration-status/HajjStatusPanel.tsx',
    'translate(`dialogTitle.${action}`)',
    under(
      'dialogTitle.',
      valuesOf('src/lib/services/hajj-dashboard/registration-status.ts', 'HAJJ_STATUS_ACTIONS'),
    ),
  ),
  lookup(
    'src/components/hajj/registration-status/HajjStatusReasonDialog.tsx',
    "translate(requiresReason ? 'reason' : 'reasonOptional')",
    ['reason', 'reasonOptional'],
  ),
  lookup(
    'src/components/hajj/dashboard-documents/HajjDocumentRow.tsx',
    "translate(props.present ? 'replace' : 'add')",
    ['replace', 'add'],
  ),
  lookup(
    ACTION_RESPONSES,
    'translate(`dashboard.api.${refusal.messageKey}`)',
    under('dashboard.api.', propertyValuesOf(REFUSAL_CODES, 'HAJJ_REFUSALS', 'messageKey')),
    'hajj',
  ),
  lookup(
    'src/lib/services/hajj-conversion/bulk-service.ts',
    'translate(`dashboard.api.${HAJJ_REFUSALS[error.code].messageKey}`)',
    under('dashboard.api.', propertyValuesOf(REFUSAL_CODES, 'HAJJ_REFUSALS', 'messageKey')),
    'hajj',
  ),
  lookup(
    'src/lib/services/hajj-conversion/bulk-service.ts',
    'translate(`dashboard.api.${HAJJ_REFUSALS.REGISTRATION_NOT_FOUND.messageKey}`)',
    ['dashboard.api.registrationNotFound'],
    'hajj',
  ),
  lookup(
    'src/components/hajj/registration-status/HajjStatusPanel.tsx',
    'translate(key)',
    valuesOf(STATUS_REASON, 'REASON_KEYS'),
    'hajj.dashboard.reason',
  ),
  lookup(
    'src/components/hajj/trips/HajjRemovePilgrimDialog.tsx',
    'translate(`reason.${reason}`)',
    under('reason.', unionOf(CONVERSION_TYPES, 'HajjRemovalReason')),
  ),
  lookup(
    'src/components/hajj/trips/HajjRemovePilgrimDialog.tsx',
    "translate(sending ? 'removing' : 'confirm')",
    ['removing', 'confirm'],
  ),
  lookup(
    'src/components/hajj/conversion/HajjConversionCheck.tsx',
    'translate(`how.${match.by}`)',
    under('how.', unionOf(CONVERSION_TYPES, 'HajjMatchedBy')),
  ),
  lookup(
    'src/app/api/organizer/hajj/registrations/export/route.ts',
    'translate(`csv.${key}`)',
    under('csv.', [
      ...literalKeysIn(CSV),
      ...under('headers.', valuesOf(CSV, 'HEADER_KEYS')),
      ...csvStatuses(),
    ]),
  ),
  lookup(CSV, 'translate(`status.${status}`)', csvStatuses(), 'hajj.csv'),
  lookup(
    'src/app/api/organizer/hajj/registrations/[id]/documents/route.ts',
    'translate(`api.document.${key}`)',
    under('api.document.', [
      ...literalKeysIn(DOCUMENT_ADD),
      ...propertyValuesOf(DOCUMENT_ADD, 'REFUSALS', 'messageKey'),
    ]),
    'hajj',
  ),
  lookup(
    'src/lib/services/hajj-registration/registration-request.ts',
    'translate(`validation.${key}`)',
    under('validation.', [
      ...literalKeysIn('src/lib/validations/hajj-registration.schema.ts'),
      ...literalKeysIn('src/lib/validations/hajj-registration-rules.ts'),
    ]),
    'hajj.public',
  ),
  lookup(
    SEASON_HTTP,
    'translate(`seasonForm.validation.${key}`)',
    under('seasonForm.validation.', literalKeysIn('src/lib/validations/hajj-season.schema.ts')),
    'hajj',
  ),
  lookup(
    SEASON_HTTP,
    'translate(`seasonForm.api.${key}`)',
    ['seasonForm.api.conflictHijriYear', 'seasonForm.api.conflictLabel'],
    'hajj',
  ),
  lookup(
    CSV,
    'translate(`headers.${key}`)',
    under('headers.', valuesOf(CSV, 'HEADER_KEYS')),
    'hajj.csv',
  ),
  lookup(
    API_RESPONSES,
    'translate(`api.${messageKey}`)',
    under('api.', propertyValuesOf(API_RESPONSES, 'RESPONSES', 'messageKey')),
    'hajj.public',
  ),
  lookup(
    DOCUMENT_ADD,
    'translate(refusal.messageKey)',
    propertyValuesOf(DOCUMENT_ADD, 'REFUSALS', 'messageKey'),
    'hajj.api.document',
  ),
  lookup(
    'src/lib/helpers/hajj-dashboard-api.ts',
    'translate(`api.${key}`)',
    under('api.', literalKeysIn('src/lib/helpers/hajj-dashboard-api.ts', 'say')),
    'hajj',
  ),
  lookup(
    'src/lib/helpers/hajj-dashboard-api.ts',
    'DUTCH(key)',
    literalKeysIn('src/lib/helpers/hajj-dashboard-api.ts', 'say'),
    'hajj.api',
  ),
  lookup(
    DEFAULT_CONTENT,
    'text(`content.faq.${position}.answer`)',
    faqKeys('answer'),
    'hajj.public.defaults',
  ),
  lookup(
    DEFAULT_CONTENT,
    'text(`content.faq.${position}.question`)',
    faqKeys('question'),
    'hajj.public.defaults',
  ),
  lookup(
    DEFAULT_CONTENT,
    'text(`content.phases.${position}`)',
    under('content.phases.', positions(numberOf(DEFAULT_CONTENT, 'PHASE_COUNT'))),
    'hajj.public.defaults',
  ),
  lookup(
    DEFAULT_CONTENT,
    'text(`content.trust.items.${position}.${field}`)',
    positions(numberOf(DEFAULT_CONTENT, 'TRUST_ITEM_COUNT')).flatMap((position) =>
      ['title', 'subtitle', 'text'].map((field) => `content.trust.items.${position}.${field}`),
    ),
    'hajj.public.defaults',
  ),
  lookup(
    'src/lib/services/hajj/default-season-placeholders.ts',
    'translate(key)',
    [...literalKeysIn(DEFAULT_CONTENT, 'text'), ...literalKeysIn(DEFAULT_STEPS, 'text')],
    'hajj.public.defaults',
  ),
  lookup(
    DEFAULT_STEPS,
    'text(`steps.${key}.${path}`)',
    propertyValuesOf(DEFAULT_STEPS, 'STEP_STRUCTURE', 'key').flatMap((key) =>
      ['title', 'intro'].map((field) => `steps.${key}.${field}`),
    ),
    'hajj.public.defaults',
  ),
  lookup(
    'src/components/hajj/analytics/AnalyticsDevices.tsx',
    'translate(`names.${row.key}`)',
    under('names.', keysOf('src/components/hajj/analytics/AnalyticsDevices.tsx', 'DEVICE_ICONS')),
  ),
  lookup(
    'src/components/hajj/analytics/AnalyticsSources.tsx',
    'translate(`names.${row.key}`)',
    under('names.', keysOf('src/components/hajj/analytics/AnalyticsSources.tsx', 'SOURCE_ICONS')),
  ),
  lookup(
    'src/components/hajj/analytics/AnalyticsFunnel.tsx',
    'translate(row.key)',
    keysOf('src/components/hajj/analytics/AnalyticsFunnel.tsx', 'STEP_ICONS'),
  ),
  lookup('src/components/hajj/analytics/AnalyticsFilterBar.tsx', 'translate(key)', [
    'today',
    '7days',
    '30days',
    'season',
    'custom',
  ]),
  lookup(
    'src/components/hajj/dashboard/HajjDocumentsBlock.tsx',
    'translate(kind)',
    valuesOf('src/components/hajj/dashboard/HajjDocumentsBlock.tsx', 'PERSON_KINDS'),
    'hajj.dashboard.documents',
  ),
  lookup(
    'src/components/hajj/seasons/HajjSeasonPublishPanel.tsx',
    'translate(`${action}.button`)',
    actionKeys('button'),
  ),
  lookup(
    'src/components/hajj/seasons/HajjSeasonPublishPanel.tsx',
    'translate(`${action}.confirm`)',
    actionKeys('confirm'),
  ),
  lookup(
    'src/components/hajj/seasons/HajjSeasonPublishPanel.tsx',
    'translate(`${action}.message`)',
    actionKeys('message'),
  ),
  lookup(
    'src/components/hajj/seasons/HajjSeasonPublishPanel.tsx',
    'translate(`${action}.title`)',
    actionKeys('title'),
  ),
  lookup(
    'src/components/hajj/seasons/HajjSeasonRow.tsx',
    'translate(`status.${season.status}`)',
    under(
      'status.',
      unionOf('src/lib/services/hajj-seasons/hajj-season-types.ts', 'HajjSeasonStatus'),
    ),
  ),
  lookup(
    'src/components/hajj/seasons/HajjSeasonRulesFields.tsx',
    'translate(`requirements.${value}`)',
    under(
      'requirements.',
      valuesOf('src/lib/validations/hajj-season.schema.ts', 'HAJJ_SEASON_REQUIREMENTS'),
    ),
  ),
  lookup(
    'src/components/hajj/seasons/HajjSectionNav.tsx',
    'translate(tab.labelKey)',
    propertyValuesOf('src/components/hajj/seasons/HajjSectionNav.tsx', 'TABS', 'labelKey'),
  ),
  lookup(
    'src/components/hajj/packages/HajjPackageRow.tsx',
    'roomType(type)',
    valuesOf(PACKAGE_SCHEMA, 'HAJJ_ROOM_TYPES'),
  ),
  lookup(
    'src/components/hajj/packages/HajjRoomTypeField.tsx',
    'roomType(type)',
    valuesOf(PACKAGE_SCHEMA, 'HAJJ_ROOM_TYPES'),
  ),
  lookup(
    'src/components/hajj/package-overview-editor/FlightPriceFields.tsx',
    'roomType(type)',
    valuesOf(PACKAGE_SCHEMA, 'HAJJ_ROOM_TYPES'),
  ),
  lookup(
    'src/components/hajj/packages/HajjSeasonTabs.tsx',
    'translate(tab.key)',
    propertyValuesOf('src/components/hajj/packages/HajjSeasonTabs.tsx', 'TABS', 'key'),
  ),
  lookup('src/components/hajj/shell/HajjCopy.tsx', 'translate(key)', hajjCopyKeys(), 'hajj.public'),
  lookup('src/hooks/useHajjPackageCopy.ts', 'translate(path)', packageCopyKeys(), 'hajj.public'),
  lookup(
    'src/components/layout/HajjNavDropdown.tsx',
    'translate(labelKey)',
    propertyValuesOf('src/components/layout/HajjNavDropdown.tsx', 'ITEMS', 'labelKey'),
  ),
  lookup('src/hooks/useHajjFailureText.ts', 'translate(fallback)', [...hajjFailureFallbacks()]),
];

function faqKeys(field: string): string[] {
  const count = numberOf(DEFAULT_CONTENT, 'FAQ_ITEM_COUNT');
  return positions(count).map((position) => `content.faq.${position}.${field}`);
}

function actionKeys(part: string): string[] {
  return unionOf('src/hooks/queries/useHajjSeasons.ts', 'HajjSeasonStatusAction').map(
    (action) => `${action}.${part}`,
  );
}

function packageCopyKeys(): string[] {
  const ui = [PACKAGE_PAGE_UI, CELEBRITY_PACKAGE_UI];
  return under('package.', matchesIn(ui, /\bcopy\(\s*'([\w.]+)'/g));
}

function hajjCopyKeys(): string[] {
  const copyCall = /\bcopy\(\s*'([\w.]+)'/g;
  return [
    // Both package page folders start with the same path; their keys are below `package.`.
    ...matchesIn(HAJJ_PUBLIC_UI, copyCall, PACKAGE_PAGE_UI),
    ...packageCopyKeys(),
    ...matchesIn(HAJJ_PUBLIC_UI, /<HajjText\s+id="([\w.]+)"/g),
  ];
}

function hajjFailureFallbacks(): string[] {
  return [
    'staleUpload',
    ...unionOf(
      'src/lib/services/hajj-registration-form/registration-api-client.ts',
      'HajjFailureFallback',
    ),
  ];
}

export const HAJJ_EXEMPTIONS: Exemption[] = [
  exempt(
    'src/lib/email/hajj-mail-language.ts',
    'translate(key)',
    'passes the key of the mail on to the translator it wraps; the mails register their own keys',
  ),
];
