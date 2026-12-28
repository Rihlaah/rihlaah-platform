import { keysOf, propertyValuesOf, unionOf, valuesOf } from './domains';
import { type Lookup, lookup, under } from './registry';

// Cards #764, #769, #772 and #830: the dynamic lookups of the organiser's list of registrations, of
// one registration, of its conversion, and of the Hajj mails.

const COMPONENTS = 'src/components/hajj';
const ADD = `${COMPONENTS}/registration-add`;
const ADD_FORM = 'src/lib/services/hajj-registration-actions/add-form.ts';
const CONVERSION = `${COMPONENTS}/conversion`;
const LIST = `${COMPONENTS}/dashboard`;
const REQUEST = `${COMPONENTS}/package-request`;
const STATUS = `${COMPONENTS}/registration-status`;
const DASHBOARD_SERVICES = 'src/lib/services/hajj-dashboard';
const STATUS_RULES = `${DASHBOARD_SERVICES}/registration-status.ts`;
const LIST_FILTERS = `${DASHBOARD_SERVICES}/list-filters.ts`;
const LIST_PROGRESS = `${DASHBOARD_SERVICES}/list-progress.ts`;
const MISSING_LABELS = `${DASHBOARD_SERVICES}/missing-labels.ts`;
const MISSING_LINES = 'src/hooks/useHajjMissingLines.ts';
const CONVERSION_TYPES = 'src/lib/services/hajj-conversion/conversion-types.ts';
const PACKAGE_SCHEMA = 'src/lib/validations/hajj-package.schema.ts';
const PACKAGE_MAIL = 'src/emails/HajjPackageRequestEmail.tsx';
const ALLOCATION_MAIL = 'src/emails/HajjAllocationEmail.tsx';
const PRICES_MAIL = 'src/emails/HajjPricesKnownEmail.tsx';
const REGISTRATION_MAIL = 'src/emails/HajjRegistrationConfirmationEmail.tsx';

const roomTypes = () => valuesOf(PACKAGE_SCHEMA, 'HAJJ_ROOM_TYPES');
const accounts = () => under('account.', unionOf(CONVERSION_TYPES, 'HajjAccountOutcome'));
const missingLabels = () => [
  ...valuesOf(MISSING_LABELS, 'CODE_KEYS'),
  ...valuesOf(MISSING_LABELS, 'PERSON_FIELD_KEYS'),
  ...valuesOf(MISSING_LABELS, 'OTHER_KEY'),
];
const stepKeys = (name: string) =>
  valuesOf(STATUS_RULES, 'HAJJ_REQUEST_STEPS').map((step) => `steps.${step}.${name}`);

/** Each text of the two request mails, with its reminder and its "still missing" version. */
function mailKeys(name: string, reminder: string[] = []): string[] {
  const missing = `missing${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  return [
    ...valuesOf(PACKAGE_MAIL, 'MAIL_TEXTS').flatMap((group) =>
      under(`${group}.`, [name, ...reminder]),
    ),
    `hajjDetailsRequest.${missing}`,
  ];
}

export const HAJJ_MAIL_LOOKUPS: Lookup[] = [
  lookup(
    PACKAGE_MAIL,
    "translate(textKey(params, 'subject'))",
    mailKeys('subject', ['reminderSubject']),
    'email',
  ),
  lookup(
    PACKAGE_MAIL,
    "translate(textKey(props, 'intro'))",
    mailKeys('intro', ['reminderIntro']),
    'email',
  ),
  ...['preview', 'headerTitle', 'cta'].map((name) =>
    lookup(PACKAGE_MAIL, `translate(textKey(props, '${name}'))`, mailKeys(name), 'email'),
  ),
  lookup(
    PACKAGE_MAIL,
    'translate(key)',
    [
      ...under('hajjDetailsRequest.', ['what', 'extra']),
      ...under('hajjPackageRequest.', ['what', 'personal', 'question']),
    ],
    'email',
  ),
  ...['title', 'text'].map((name) =>
    lookup(
      ALLOCATION_MAIL,
      `translate(\`hajjAllocation.next.\${step}.${name}\`)`,
      valuesOf(ALLOCATION_MAIL, 'NEXT_STEPS').map((step) => `hajjAllocation.next.${step}.${name}`),
      'email',
    ),
  ),
  lookup(
    REGISTRATION_MAIL,
    'translate(`hajjRegistration.missingPhotos.${key}`)',
    under('hajjRegistration.missingPhotos.', ['pasfoto', 'passport', 'both']),
    'email',
  ),
  lookup(
    PRICES_MAIL,
    'translate(`hajjPricesKnown.${name}`)',
    under('hajjPricesKnown.', valuesOf(PRICES_MAIL, 'PARAGRAPHS')),
    'email',
  ),
];

const LIST_LOOKUPS: Lookup[] = [
  lookup(
    `${LIST}/HajjOutsideResults.tsx`,
    'translate(`views.${tab}`)',
    under('views.', valuesOf(LIST_FILTERS, 'HAJJ_LIST_TABS')),
  ),
  lookup(`${LIST}/HajjViewTabs.tsx`, 'translate(view)', valuesOf(LIST_FILTERS, 'HAJJ_LIST_TABS')),
  lookup(
    `${LIST}/HajjProgressCell.tsx`,
    'translate(progress.line)',
    unionOf(LIST_PROGRESS, 'HajjProgressLine'),
  ),
  lookup(
    `${LIST}/HajjRegistrationsTable.tsx`,
    'translate(key)',
    propertyValuesOf(`${LIST}/HajjRegistrationsTable.tsx`, 'COLUMNS', 'key'),
  ),
  lookup(
    `${LIST}/HajjStatusBadge.tsx`,
    'translate(`status.${status}`)',
    under('status.', keysOf(`${LIST}/HajjStatusBadge.tsx`, 'TONES')),
  ),
];

const REQUEST_LOOKUPS: Lookup[] = [
  ...['button', 'intro'].map((name) =>
    lookup(
      `${REQUEST}/HajjRequestDialog.tsx`,
      `translate(\`steps.\${step}.${name}\`)`,
      stepKeys(name),
    ),
  ),
  lookup(
    `${REQUEST}/HajjSendLinkButton.tsx`,
    "translate(`steps.package_check.${variant === 'button' ? 'button' : 'again'}`)",
    under('steps.package_check.', ['button', 'again']),
  ),
  lookup(
    `${REQUEST}/HajjSendLinkButton.tsx`,
    'translate(`steps.details.${variant}`)',
    under('steps.details.', ['button', 'again', 'missing']),
  ),
  lookup(
    `${REQUEST}/HajjSkipReasonText.tsx`,
    'translate(`reason.${reason}`)',
    under(
      'reason.',
      unionOf('src/lib/services/hajj-package-request/bulk-request.ts', 'HajjSkipReason'),
    ),
  ),
];

const DETAIL_LOOKUPS: Lookup[] = [
  lookup(`${STATUS}/HajjMoreActions.tsx`, 'translate(action)', [
    ...valuesOf(STATUS_RULES, 'HAJJ_STATUS_ACTIONS'),
    ...unionOf(`${STATUS}/HajjMoreActions.tsx`, 'HajjMenuAction'),
  ]),
  lookup(
    `${STATUS}/HajjNextStep.tsx`,
    'translate(`actions.${action}`)',
    under('actions.', ['convert', 'reopen']),
  ),
  lookup(
    `${STATUS}/HajjNextStep.tsx`,
    'translate(`missing.${missingKeyOf(item)}`)',
    under('missing.', missingLabels()),
  ),
  lookup(
    `${STATUS}/HajjNextStep.tsx`,
    'translate(`text.${line}`)',
    under('text.', unionOf(LIST_PROGRESS, 'HajjProgressLine')),
  ),
  lookup(
    `${STATUS}/HajjStepBar.tsx`,
    'translate(`next.step.${step}`)',
    under('next.step.', valuesOf(`${STATUS}/HajjStepBar.tsx`, 'STEPS')),
  ),
  lookup(`${STATUS}/HajjStepFacts.tsx`, 'translate(type)', roomTypes()),
  lookup(
    `${STATUS}/HajjStepFacts.tsx`,
    'translate(`steps.state.${detailsState}`)',
    under('steps.state.', valuesOf(LIST_FILTERS, 'HAJJ_DETAILS_STATES')),
  ),
  lookup(
    `${STATUS}/HajjStepFacts.tsx`,
    'translate(`next.fact.${key}`)',
    under('next.fact.', ['package', 'trip', 'roomType', 'reportedCount', 'reportedAt', 'details']),
  ),
  lookup(
    `${COMPONENTS}/registration-edit/HajjPackageSection.tsx`,
    'translate(chosen)',
    roomTypes(),
  ),
];

const CONVERSION_LOOKUPS: Lookup[] = [
  lookup(
    `${CONVERSION}/HajjBulkConversionResult.tsx`,
    'translate(`account.${person.account}`)',
    accounts(),
  ),
  lookup(`${CONVERSION}/HajjConversionOutcome.tsx`, 'translate(`account.${account}`)', accounts()),
  lookup(
    `${CONVERSION}/HajjConversionOutcome.tsx`,
    'translate(`badge.${BADGES[account].label}`)',
    under('badge.', propertyValuesOf(`${CONVERSION}/HajjConversionOutcome.tsx`, 'BADGES', 'label')),
  ),
  lookup(
    `${CONVERSION}/HajjConversionCheck.tsx`,
    "translate(`person.${RELATIONSHIPS.find((known) => known === person.relationship) ?? 'other'}`)",
    under('person.', [
      ...valuesOf(`${CONVERSION}/HajjConversionCheck.tsx`, 'RELATIONSHIPS'),
      'other',
    ]),
  ),
  ...['room', 'roomType'].map((name) =>
    lookup(
      `${CONVERSION}/HajjConversionCheck.tsx`,
      `translate(\`room.\${${name}}\`)`,
      under('room.', roomTypes()),
    ),
  ),
  lookup(
    `${CONVERSION}/HajjConversionNotices.tsx`,
    'translate(`kind.${document.kind}`)',
    under('kind.', unionOf(CONVERSION_TYPES, 'HajjDocumentCopyKind')),
  ),
  lookup(
    `${CONVERSION}/HajjConversionNotices.tsx`,
    'translate(`mail.${mail}`)',
    under('mail.', unionOf(CONVERSION_TYPES, 'HajjAllocationMailOutcome')),
  ),
  lookup(MISSING_LINES, 'translate(explained)', valuesOf(MISSING_LINES, 'EXPLAINED')),
  lookup(MISSING_LINES, 'field(missingKeyOf(item))', missingLabels()),
  lookup(
    'src/lib/services/hajj-package/package-refusal-text.ts',
    'translate(`package.api.${reason}`)',
    under(
      'package.api.',
      unionOf('src/lib/services/hajj-package/package-outcome.ts', 'HajjPackageReason'),
    ),
    'hajj.public',
  ),
];

export const HAJJ_REGISTRATION_LOOKUPS: Lookup[] = [
  lookup(
    `${ADD}/HajjAddRegistrationForm.tsx`,
    'labels(name)',
    valuesOf(ADD_FORM, 'HAJJ_ADD_FIELDS'),
  ),
  lookup(
    `${ADD}/HajjAddFields.tsx`,
    'translate(gender)',
    valuesOf(`${ADD}/HajjAddFields.tsx`, 'GENDERS'),
  ),
  lookup(
    `${ADD}/HajjAddRegistration.tsx`,
    'translate(`question.${question}`)',
    under('question.', ['sent', 'failed', 'notAsked']),
  ),
  lookup(
    'src/hooks/useHajjAddRegistration.ts',
    'translate(`problems.${problem.key}`)',
    under('problems.', ['required', 'phone', 'check']),
  ),
  ...LIST_LOOKUPS,
  ...REQUEST_LOOKUPS,
  ...DETAIL_LOOKUPS,
  ...CONVERSION_LOOKUPS,
];
