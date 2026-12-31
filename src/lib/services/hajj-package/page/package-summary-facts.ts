import { countryOptions } from './package-countries';
import { nationalityWord } from './package-nationalities';
import { typedDateOf } from './package-typed-dates';

import type { HajjPackageOpenView, HajjPackagePerson } from '../package-types';
import type { PackageCopy } from './package-missing';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// The label and value rows of the saved summary of the Celebrity Hajj page, the rows and order of
// celebrityhajj.nl. Client safe.

export type Fact = [term: string, value: string | null | undefined];

export interface FactContext {
  view: HajjPackageOpenView;
  copy: PackageCopy;
  locale: EnabledLocale;
}

const joined = (parts: (string | null | undefined)[], separator: string) =>
  parts.filter(Boolean).join(separator);

function roomName({ copy }: FactContext, roomType: string | null): string {
  return roomType ? copy('rooms.type', { count: Number.parseInt(roomType, 10) }) : '';
}

function nationalityName({ locale }: FactContext, code: string | null): string {
  if (!code || locale === 'nl') {
    return nationalityWord(code ?? '');
  }
  return countryOptions(locale, code).find((option) => option.value === code)?.label ?? code;
}

export function packageFacts(context: FactContext): Fact[] {
  const { view, copy } = context;
  const { registration, packages, persons } = view;
  const chosen = packages.find((option) => option.id === registration.package_id);
  const isPerPerson = persons.some((person) => person.room_type);
  const room = isPerPerson
    ? copy('celebrity.summary.perPerson')
    : roomName(context, registration.room_type);
  return [
    [copy('celebrity.summary.chosenPackage'), chosen?.name],
    [copy('celebrity.summary.nusukPackage'), chosen?.nusuk_package_name],
    [copy('celebrity.summary.personCount'), String(registration.reported_person_count ?? 1)],
    [copy('celebrity.summary.room'), room],
    [copy('celebrity.summary.reference'), registration.nusuk_reference],
    [
      copy('celebrity.summary.confirmation'),
      registration.has_nusuk_confirmation ? copy('celebrity.summary.added') : '',
    ],
  ];
}

function applicantFacts({ view, copy }: FactContext, person: HajjPackagePerson): Fact[] {
  const { contact } = view.registration;
  return [
    [copy('celebrity.summary.gender'), person.gender && copy(`genders.${person.gender}`)],
    [copy('celebrity.summary.email'), contact.email],
    [copy('celebrity.summary.phone'), contact.phone],
  ];
}

function travellerFacts({ copy }: FactContext, person: HajjPackagePerson): Fact[] {
  // Nothing is said of the login of somebody without a name yet.
  const linked = person.first_name ? copy('celebrity.summary.linked') : '';
  const type = person.person_type === 'adult' ? 'adult' : 'child';
  const facts: Fact[] = [
    [copy('celebrity.summary.personType'), copy(`personTypes.${type}`)],
    [
      copy('celebrity.summary.relationship'),
      person.relationship && copy(`relationships.${person.relationship}`),
    ],
    [copy('celebrity.summary.gender'), person.gender && copy(`genders.${person.gender}`)],
    [copy('celebrity.summary.email'), person.email || linked],
  ];
  return person.phone ? [...facts, [copy('celebrity.summary.phone'), person.phone]] : facts;
}

function contactFacts({ view, copy }: FactContext, person: HajjPackagePerson): Fact[] {
  const { address, emergency } = view.registration;
  const street = joined([address.street, address.house_number], ' ');
  const town = joined([address.postal_code, address.city], ' ');
  return [
    [copy('celebrity.summary.address'), joined([street, town], ', ')],
    [
      copy('celebrity.summary.emergency'),
      joined([emergency.name, emergency.relationship, emergency.phone], ', '),
    ],
    [copy('celebrity.summary.account'), person.nusuk_account_email],
  ];
}

export function personFacts(context: FactContext, person: HajjPackagePerson): Fact[] {
  const { view, copy } = context;
  const isMain = person.is_main_applicant;
  const photos = [
    person.has_photo ? copy('celebrity.summary.pasfoto') : null,
    person.has_passport_copy ? copy('celebrity.summary.passportCopy') : null,
  ];
  const room = person.room_type ?? view.registration.room_type;
  return [
    ...(isMain ? applicantFacts(context, person) : travellerFacts(context, person)),
    [copy('celebrity.summary.birth'), typedDateOf(person.date_of_birth ?? '')],
    [copy('celebrity.summary.nationality'), nationalityName(context, person.nationality)],
    [copy('celebrity.summary.passport'), person.passport_number],
    [copy('celebrity.summary.expiry'), typedDateOf(person.passport_expiry_date ?? '')],
    [copy('celebrity.summary.room'), roomName(context, room)],
    ...(isMain ? contactFacts(context, person) : []),
    [copy('celebrity.summary.photos'), joined(photos, ', ')],
  ];
}
