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
import { type Exemption, type Lookup, lookup, under } from './registry';

// Card #703: the dynamic lookups of the Hajj dashboard, seasons, analytics and public page.

const CSV = 'src/lib/services/hajj-export/hajj-registrations-csv.ts';
const DOCUMENT_ADD = 'src/lib/services/hajj-document-add/add-document-responses.ts';
const API_RESPONSES = 'src/lib/services/hajj-registration/hajj-api-responses.ts';
const DEFAULT_CONTENT = 'src/lib/services/hajj/default-season-content.ts';
const DEFAULT_STEPS = 'src/lib/services/hajj/default-season-steps.ts';
const STATUS_RULES = 'src/lib/services/hajj-dashboard/registration-status.ts';
const MISSING_LABELS = 'src/lib/services/hajj-dashboard/missing-labels.ts';
const STATUS_REASON = 'src/lib/services/hajj-dashboard/status-reason.ts';
const ACTION_RESPONSES = 'src/lib/services/hajj-registration-actions/responses.ts';
const REFUSAL_CODES = 'src/lib/services/hajj-registration-actions/refusals.ts';
const SEASON_HTTP = 'src/lib/services/hajj-seasons/hajj-season-http.ts';
const PACKAGE_SCHEMA = 'src/lib/validations/hajj-package.schema.ts';
const CONVERSION_TYPES = 'src/lib/services/hajj-conversion/conversion-types.ts';
const CONVERSION_MISSING = 'src/components/hajj/conversion/HajjConversionMissing.tsx';
const CONVERSION_OUTCOME = 'src/components/hajj/conversion/HajjConversionOutcome.tsx';
const PACKAGE_ROUTE = 'src/lib/services/hajj-package/package-public-route.ts';
const PACKAGE_SITE_ROUTE = 'src/lib/services/hajj-package/package-site-route.ts';
const PACKAGE_OUTCOME = 'src/lib/services/hajj-package/package-outcome.ts';
const PACKAGE_BODY = 'src/lib/services/hajj-package/package-body.ts';
const PACKAGE_SAVE_SCHEMA = 'src/lib/validations/hajj-package-save.schema.ts';
const HAJJ_PUBLIC_UI = ['src/components/hajj', 'src/app/(public)/hajj'];
// Card #768: the `copy` of the package page reads below hajj.public.package.
const PACKAGE_PAGE_UI = 'src/components/hajj/package/';

// Card #830: the mail of each step has its own group of texts.
const PACKAGE_MAIL = 'src/emails/HajjPackageRequestEmail.tsx';
const mailKeys = (...names: string[]) =>
  valuesOf(PACKAGE_MAIL, 'MAIL_TEXTS').flatMap((group) => under(`${group}.`, names));
const PACKAGE_MAIL_LOOKUPS: Lookup[] = [
  lookup(
    PACKAGE_MAIL,
    "translate(`${MAIL_TEXTS[params.step]}.${params.reminder ? 'reminderSubject' : 'subject'}`)",
    mailKeys('reminderSubject', 'subject'),
    'email',
  ),
  lookup(
    PACKAGE_MAIL,
    "translate(`${texts}.${props.reminder ? 'reminderIntro' : 'intro'}`)",
    mailKeys('reminderIntro', 'intro'),
    'email',
  ),
  ...['preview', 'headerTitle', 'cta', 'what', 'extra'].map((name) =>
    lookup(PACKAGE_MAIL, `translate(\`\${texts}.${name}\`)`, mailKeys(name), 'email'),
  ),
];

const LIST_FILTERS = 'src/lib/services/hajj-dashboard/list-filters.ts';
const stepKeys = (...names: string[]) =>
  valuesOf(STATUS_RULES, 'HAJJ_REQUEST_STEPS').flatMap((step) => under(`steps.${step}.`, names));
const REQUEST_STEP_LOOKUPS: Lookup[] = [
  lookup(
    'src/components/hajj/package-request/HajjBulkPackageRequest.tsx',
    'translate(`steps.${step}.button`)',
    stepKeys('button'),
  ),
  lookup(
    'src/components/hajj/package-request/HajjBulkProgress.tsx',
    'translate(`steps.${requestStep}.none`)',
    stepKeys('none'),
  ),
  lookup(
    'src/components/hajj/package-request/HajjBulkProgress.tsx',
    'translate(`steps.${requestStep}.confirm`)',
    stepKeys('confirm'),
  ),
  lookup(
    'src/components/hajj/package-request/HajjSendLinkButton.tsx',
    "translate(`steps.${step}.${again ? 'again' : 'button'}`)",
    stepKeys('again', 'button'),
  ),
  lookup(
    'src/components/hajj/dashboard/HajjStepFilters.tsx',
    'translate(`steps.state.${state}`)',
    under('steps.state.', valuesOf(LIST_FILTERS, 'HAJJ_DETAILS_STATES')),
  ),
  lookup(
    'src/components/hajj/dashboard/HajjStepCells.tsx',
    'translate(`state.${row.detailsState}`)',
    under('state.', valuesOf(LIST_FILTERS, 'HAJJ_DETAILS_STATES')),
  ),
];

export const HAJJ_LOOKUPS: Lookup[] = [
  lookup(
    PACKAGE_SITE_ROUTE,
    'translate(`package.api.${refusal.reason}`)',
    under('package.api.', unionOf(PACKAGE_OUTCOME, 'HajjPackageReason')),
    'hajj.public',
  ),
  lookup(
    PACKAGE_ROUTE,
    'translate(`package.api.${refusal.reason}`)',
    under('package.api.', unionOf(PACKAGE_OUTCOME, 'HajjPackageReason')),
    'hajj.public',
  ),
  lookup(
    PACKAGE_BODY,
    'translate(`package.validation.${key}`)',
    under('package.validation.', literalKeysIn(PACKAGE_SAVE_SCHEMA)),
    'hajj.public',
  ),
  // Passes on the key of the template; the keys with a "je" text of their own must exist too.
  lookup(
    'src/lib/email/hajj-mail-language.ts',
    'translate(key)',
    keysOf('src/lib/email/hajj-informal-copy.ts', 'INFORMAL_HAJJ_MAIL_NL'),
    'email',
  ),
  ...PACKAGE_MAIL_LOOKUPS,
  ...REQUEST_STEP_LOOKUPS,
  lookup(
    'src/components/hajj/registration-add/HajjAddRegistrationForm.tsx',
    'edit(`fields.${name}`)',
    under(
      'fields.',
      valuesOf('src/components/hajj/registration-add/HajjAddRegistrationForm.tsx', 'TEXT_FIELDS'),
    ),
    'hajj.dashboard.edit',
  ),
  lookup(
    'src/components/hajj/registration-add/HajjAddRegistrationForm.tsx',
    'edit(`gender.${value}`)',
    under(
      'gender.',
      valuesOf('src/components/hajj/registration-add/HajjAddRegistrationForm.tsx', 'GENDERS'),
    ),
    'hajj.dashboard.edit',
  ),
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
    'translate(offered)',
    valuesOf('src/lib/services/hajj-dashboard/registration-status.ts', 'HAJJ_STATUS_ACTIONS'),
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
    'src/components/hajj/conversion/HajjConversionCheck.tsx',
    'rooms(roomType)',
    valuesOf(PACKAGE_SCHEMA, 'HAJJ_ROOM_TYPES'),
  ),
  lookup(CONVERSION_MISSING, 'field(missingKeyOf(item))', [
    ...valuesOf(MISSING_LABELS, 'CODE_KEYS'),
    ...valuesOf(MISSING_LABELS, 'PERSON_FIELD_KEYS'),
    ...valuesOf(MISSING_LABELS, 'OTHER_KEY'),
  ]),
  lookup(CONVERSION_MISSING, 'translate(explained)', valuesOf(CONVERSION_MISSING, 'EXPLAINED')),
  lookup(
    CONVERSION_OUTCOME,
    'translate(`account.${person.account}`)',
    under('account.', unionOf(CONVERSION_TYPES, 'HajjAccountOutcome')),
  ),
  lookup(
    CONVERSION_OUTCOME,
    'translate(`kind.${document.kind}`)',
    under('kind.', unionOf(CONVERSION_TYPES, 'HajjDocumentCopyKind')),
  ),
  lookup(
    CONVERSION_OUTCOME,
    'translate(`mail.${mail}`)',
    under('mail.', unionOf(CONVERSION_TYPES, 'HajjAllocationMailOutcome')),
  ),
  lookup('src/components/hajj/dashboard/HajjCompleteness.tsx', 'translate(missingKeyOf(item))', [
    ...valuesOf(MISSING_LABELS, 'CODE_KEYS'),
    ...valuesOf(MISSING_LABELS, 'PERSON_FIELD_KEYS'),
    ...valuesOf(MISSING_LABELS, 'OTHER_KEY'),
  ]),
  lookup(
    'src/components/hajj/dashboard/HajjStatusBadge.tsx',
    'translate(`status.${status}`)',
    under('status.', valuesOf(STATUS_RULES, 'HAJJ_REGISTRATION_STATUSES')),
  ),
  lookup(
    'src/components/hajj/dashboard/HajjStatusFilter.tsx',
    'translate(`status.${status}`)',
    under('status.', valuesOf(STATUS_RULES, 'HAJJ_REGISTRATION_STATUSES')),
  ),
  lookup(
    'src/app/api/organizer/hajj/registrations/export/route.ts',
    'translate(`csv.${key}`)',
    under('csv.', [
      ...literalKeysIn(CSV),
      ...under('headers.', valuesOf(CSV, 'HEADER_KEYS')),
      ...under('status.', valuesOf(STATUS_RULES, 'HAJJ_REGISTRATION_STATUSES')),
    ]),
  ),
  lookup(
    CSV,
    'translate(`status.${status}`)',
    under('status.', valuesOf(STATUS_RULES, 'HAJJ_REGISTRATION_STATUSES')),
    'hajj.csv',
  ),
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
    'src/components/hajj/packages/HajjSeasonTabs.tsx',
    'translate(tab.key)',
    propertyValuesOf('src/components/hajj/packages/HajjSeasonTabs.tsx', 'TABS', 'key'),
  ),
  lookup('src/components/hajj/shell/HajjCopy.tsx', 'translate(key)', hajjCopyKeys(), 'hajj.public'),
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

function hajjCopyKeys(): string[] {
  const copyCall = /\bcopy\(\s*'([\w.]+)'/g;
  return [
    ...matchesIn(HAJJ_PUBLIC_UI, copyCall, PACKAGE_PAGE_UI),
    ...under('package.', matchesIn([PACKAGE_PAGE_UI], copyCall)),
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

export const HAJJ_EXEMPTIONS: Exemption[] = [];
