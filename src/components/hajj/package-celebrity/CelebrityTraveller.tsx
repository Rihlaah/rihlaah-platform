'use client';

import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_PERSON } from '@/lib/utils/hajj-landing-styles';
import { FAILURE_BOX } from '@/lib/utils/hajj-package-styles';
import {
  HAJJ_CUSTOMER_PERSON_TYPES,
  HAJJ_RELATIONSHIPS,
} from '@/lib/validations/hajj-package-save.schema';
import { HAJJ_GENDERS } from '@/lib/validations/hajj-registration.schema';
import ChoiceField from '@/components/hajj/registration/ChoiceField';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import { PackageInput, PackageSelect } from '../package/PackageFields';
import TravellerEmailField from '../package/TravellerEmailField';
import { BirthFields, ExpiryField } from './CelebrityFields';
import CelebrityPhotos from './CelebrityPhotos';

// The lengths the text fields of celebrityhajj.nl stop at.
const MAX = { name: 100, phone: 30, passport: 24 } as const;

// "self" is the main applicant, who is not in this list.
const RELATIONSHIPS = HAJJ_RELATIONSHIPS.filter((relation) => relation !== 'self');

interface ChoiceProps {
  path: string;
  legend: string;
  value: string;
  options: readonly string[];
  words: string;
}

function Choice({ path, legend, value, options, words }: ChoiceProps) {
  const { errors, set } = usePackageForm();
  const copy = useHajjPackageCopy();
  return (
    <ChoiceField
      path={path}
      legend={legend}
      value={value}
      options={options.map((option) => ({ value: option, label: copy(`${words}.${option}`) }))}
      onChange={(next) => set(path, next)}
      error={errors[path]}
    />
  );
}

function IdentityFields({ index }: { index: number }) {
  const { form } = usePackageForm();
  const copy = useHajjPackageCopy();
  const prefix = `companions.${index}`;
  const traveller = form.companions[index]!;
  return (
    <>
      <Choice
        path={`${prefix}.person_type`}
        legend={copy('fields.person_type')}
        value={traveller.person_type}
        options={HAJJ_CUSTOMER_PERSON_TYPES}
        words="personTypes"
      />
      {(['first_name', 'last_name'] as const).map((field) => (
        <PackageInput
          key={field}
          path={`${prefix}.${field}`}
          label={copy(`fields.${field}`)}
          placeholder={copy('celebrity.placeholders.passportName')}
          maxLength={MAX.name}
          dir="auto"
        />
      ))}
      <Choice
        path={`${prefix}.gender`}
        legend={copy('fields.gender')}
        value={traveller.gender}
        options={HAJJ_GENDERS}
        words="genders"
      />
    </>
  );
}

function TravellerFields({ index }: { index: number }) {
  const { view, form } = usePackageForm();
  const copy = useHajjPackageCopy();
  const prefix = `companions.${index}`;
  const stored = view.persons.find((person) => person.id === form.companions[index]!.id);
  return (
    <>
      <IdentityFields index={index} />
      <BirthFields prefix={prefix} />
      <PackageInput
        path={`${prefix}.passport_number`}
        label={copy('fields.passport_number')}
        placeholder={copy('celebrity.placeholders.passportNumber')}
        maxLength={MAX.passport}
        dir="ltr"
      />
      <ExpiryField prefix={prefix} stored={stored} />
      <PackageSelect
        path={`${prefix}.relationship`}
        label={copy('fields.relationship')}
        placeholder={copy('celebrity.prompts.relationship')}
        options={RELATIONSHIPS.map((value) => ({ value, label: copy(`relationships.${value}`) }))}
      />
      <TravellerEmailField index={index} placeholder={copy('celebrity.placeholders.email')} />
      <PackageInput
        path={`${prefix}.phone`}
        label={copy('fields.phone')}
        placeholder={copy('celebrity.placeholders.phone')}
        maxLength={MAX.phone}
        type="tel"
        autoComplete="off"
        dir="ltr"
      />
    </>
  );
}

export default function CelebrityTraveller({ index }: { index: number }) {
  const { view, form, errors, failure } = usePackageForm();
  const copy = useHajjPackageCopy();
  const traveller = form.companions[index]!;
  const prefix = `companions.${index}`;
  const number = index + 1;
  const titleId = `hajj-traveller-${traveller.key}`;
  const isRefused = Object.keys(errors).some((path) => path.startsWith(`${prefix}.`));
  const title = traveller.first_name
    ? copy('celebrity.travellers.named', { number, name: traveller.first_name })
    : copy('travellers.name', { number });
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 id={titleId} className={CARD_TITLE_PERSON}>
          {title}
        </h3>
        {isRefused && (
          <span className="rounded-[7px] border border-amber-300 bg-amber-50 px-3 py-1 text-sm font-medium text-amber-900">
            {copy('travellers.check')}
          </span>
        )}
      </div>
      {failure && errors[`${prefix}.passport_number`] && (
        <p role="alert" className={FAILURE_BOX}>
          {failure}
        </p>
      )}
      <div className={`${PANEL_CARD} flex flex-col gap-6`}>
        <TravellerFields index={index} />
      </div>
      <CelebrityPhotos
        prefix={prefix}
        personKey={traveller.key}
        stored={view.persons.find((person) => person.id === traveller.id)}
        travellerNumber={number}
      />
    </section>
  );
}
