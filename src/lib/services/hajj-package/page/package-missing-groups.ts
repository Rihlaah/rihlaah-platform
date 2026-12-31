import { MISSING_FIELDS, neededItems } from './package-missing';

import type { HajjPackageMissingItem } from '../package-types';
import type { PackageCheck } from './package-form-errors';

// "Nog nodig" of the Celebrity Hajj page: per group, the way celebrityhajj.nl lists it. A passport
// that is not valid long enough is a warning at the traveller, not a missing item. Client safe.

export interface MissingGroup {
  key: string;
  title: string;
  items: string[];
}

const PACKAGE = 'package';
const APPLICANT = 'applicant';
const OTHER = 'other';
const UNKNOWN = 'celebrity.items.unknown';

const SIMPLE: Readonly<Record<string, [group: string, key: string]>> = {
  PACKAGE_MISSING: [PACKAGE, 'celebrity.items.package'],
  NUSUK_REFERENCE_MISSING: [PACKAGE, 'celebrity.items.reference'],
  NUSUK_CONFIRMATION_MISSING: [PACKAGE, 'celebrity.items.confirmation'],
  NUSUK_ACCOUNT_EMAIL_MISSING: [APPLICANT, 'celebrity.items.nusukEmail'],
};
const EMERGENCY: Readonly<Record<string, string>> = {
  name: 'celebrity.items.emergencyName',
  phone: 'celebrity.items.emergencyPhone',
  relationship: 'celebrity.items.emergencyRelationship',
};
const TRAVELLER_ITEMS: Readonly<Record<string, string>> = {
  OWN_EMAIL: 'celebrity.items.email',
  BLANK_TRAVELLER: 'celebrity.items.everything',
};

function fieldKey(field = ''): string {
  if (field === 'passport_expiry_date') {
    return 'celebrity.items.passport_expiry_date';
  }
  const isKnown = (MISSING_FIELDS as readonly string[]).includes(field);
  return isKnown ? `missing.fields.${field}` : UNKNOWN;
}

interface Owners {
  applicantId: string | undefined;
  travellerIds: Set<string>;
}

function ownerOf(id = '', { applicantId, travellerIds }: Owners): string {
  if (id === applicantId) {
    return APPLICANT;
  }
  return travellerIds.has(id) ? id : OTHER;
}

/** The group of an item and the key of its words. */
function placed(item: HajjPackageMissingItem, owners: Owners): [group: string, key: string] {
  const { code, field, person_id: id } = item;
  if (Object.hasOwn(SIMPLE, code)) {
    return SIMPLE[code]!;
  }
  if (code === 'ADDRESS_MISSING') {
    return [APPLICANT, fieldKey(field)];
  }
  if (code === 'EMERGENCY_CONTACT_MISSING') {
    return [APPLICANT, EMERGENCY[field ?? ''] ?? UNKNOWN];
  }
  if (code === 'PERSON_FIELD_MISSING') {
    return [ownerOf(id, owners), fieldKey(field)];
  }
  return Object.hasOwn(TRAVELLER_ITEMS, code)
    ? [ownerOf(id, owners), TRAVELLER_ITEMS[code]!]
    : [OTHER, UNKNOWN];
}

export function missingGroups(check: PackageCheck): MissingGroup[] {
  const { copy } = check;
  const { items, persons } = neededItems(check);
  const travellers = persons.filter((person) => !person.is_main_applicant);
  const owners = {
    applicantId: persons.find((person) => person.is_main_applicant)?.id,
    travellerIds: new Set(travellers.map((person) => person.id)),
  };
  const wordsByGroup = new Map<string, Set<string>>();
  for (const item of items.filter(({ code }) => code !== 'PASSPORT_NOT_VALID')) {
    const [group, key] = placed(item, owners);
    wordsByGroup.set(group, (wordsByGroup.get(group) ?? new Set()).add(copy(key)));
  }
  const titles = [
    [PACKAGE, copy('celebrity.groups.package')],
    [APPLICANT, copy('celebrity.groups.applicant')],
    ...travellers.map(({ id, sort_order: number, first_name: name }) => {
      const title = name
        ? copy('celebrity.travellers.named', { number, name })
        : copy('travellers.name', { number });
      return [id, title];
    }),
    [OTHER, copy('celebrity.groups.other')],
  ];
  return titles.flatMap(([key, title]) => {
    const words = wordsByGroup.get(key!);
    return words ? [{ key: key!, title: title!, items: [...words] }] : [];
  });
}
