import { keysOf, valuesOf } from './domains';
import { type Lookup, lookup, under } from './registry';

// Card #860: the dynamic lookups of the Hajj potentials.

const UI = 'src/components/hajj/potentials';
const TYPES = 'src/lib/services/hajj-potentials/potential-types.ts';
const FORM = 'src/lib/services/hajj-potentials/potential-form.ts';
const FIELD_INPUT = `${UI}/HajjPotentialFieldInput.tsx`;

const statuses = () => valuesOf(TYPES, 'HAJJ_POTENTIAL_STATUSES');

/** Every input of the form, by field name. */
const FIELD_NAMES = [
  'first_name',
  'last_name',
  'gender',
  'email',
  'phone',
  'passport_number',
  'companion_count',
  'registered_for',
  'contact_relation',
  'contact_first_name',
  'contact_last_name',
  'nusuk_status',
  'wheelchair',
  'nationality',
  'passport_expiry_date',
  'call_me',
  'news_mail',
  'news_wa',
];

function optionKeys(): string[] {
  const options: Record<string, string[]> = {
    gender: ['male', 'female'],
    registered_for: ['self', 'other'],
    nusuk_status: ['no', 'yes', 'busy'],
    wheelchair: ['no', 'far', 'always'],
    custom: ['yes', 'no'],
  };
  // The lists themselves are in the form; a list added there without a text fails here.
  return keysOf(FORM, 'HAJJ_POTENTIAL_OPTIONS').flatMap((name) =>
    under(`options.${name}.`, options[name] ?? ['missing']),
  );
}

export const HAJJ_POTENTIAL_LOOKUPS: Lookup[] = [
  lookup(
    FIELD_INPUT,
    "translate(`options.${field.question ? 'custom' : field.name}.${value}`)",
    optionKeys(),
  ),
  lookup(FIELD_INPUT, 'translate(`fields.${field.name}`)', under('fields.', FIELD_NAMES)),
  lookup(FIELD_INPUT, 'translate(`options.custom.${text}`)', [
    'options.custom.yes',
    'options.custom.no',
  ]),
  lookup(`${UI}/HajjPotentialStatusBadge.tsx`, 'translate(status)', statuses()),
  lookup(
    `${UI}/HajjPotentialStatusChoice.tsx`,
    'translate(`status.${option}`)',
    under('status.', statuses()),
  ),
  lookup(`${UI}/HajjPotentialsPage.tsx`, 'translate(tab)', ['all', ...statuses()]),
  lookup(`${UI}/HajjPotentialsPage.tsx`, 'translate(`empty.${emptyTextKey({ data, state })}`)', [
    'empty.noResults',
    'empty.emptyPage',
    'empty.noStatusResults',
    'empty.noPotentials',
  ]),
  lookup(`${UI}/HajjPotentialsTable.tsx`, 'translate(key)', [
    'name',
    'contact',
    'filled',
    'photos',
    'comments',
    'status',
    'firstSeen',
    'lastActivity',
  ]),
];
