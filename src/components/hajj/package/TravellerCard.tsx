'use client';

import { isTravellerComplete } from '@/lib/services/hajj-package/page/package-missing';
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

import PackageDocuments from './PackageDocuments';
import { PackageInput, PackageSelect } from './PackageFields';
import PersonFields from './PersonFields';
import TravellerEmailField from './TravellerEmailField';

const STATUS_BADGE = 'rounded-full px-3 py-1 text-sm font-bold';

// "self" is the main applicant, who is not in this list.
const TRAVELLER_RELATIONSHIPS = HAJJ_RELATIONSHIPS.filter((relation) => relation !== 'self');

function KindFields({ prefix }: { prefix: string }) {
  const copy = useHajjPackageCopy();
  return (
    <>
      <PackageSelect
        path={`${prefix}.person_type`}
        label={copy('fields.person_type')}
        options={HAJJ_CUSTOMER_PERSON_TYPES.map((value) => ({
          value,
          label: copy(`personTypes.${value}`),
        }))}
      />
      <PackageSelect
        path={`${prefix}.relationship`}
        label={copy('fields.relationship')}
        placeholder={copy('fields.choose')}
        options={TRAVELLER_RELATIONSHIPS.map((value) => ({
          value,
          label: copy(`relationships.${value}`),
        }))}
      />
    </>
  );
}

function PassportNameFields({ index }: { index: number }) {
  const { form, errors, set } = usePackageForm();
  const copy = useHajjPackageCopy();
  const prefix = `companions.${index}`;
  return (
    <>
      <PackageInput path={`${prefix}.first_name`} label={copy('fields.first_name')} dir="auto" />
      <PackageInput path={`${prefix}.last_name`} label={copy('fields.last_name')} dir="auto" />
      <ChoiceField
        path={`${prefix}.gender`}
        legend={copy('fields.gender')}
        value={form.companions[index]!.gender}
        options={HAJJ_GENDERS.map((value) => ({ value, label: copy(`genders.${value}`) }))}
        onChange={(value) => set(`${prefix}.gender`, value)}
        error={errors[`${prefix}.gender`]}
      />
      <PackageInput
        path={`${prefix}.passport_number`}
        label={copy('fields.passport_number')}
        dir="ltr"
      />
    </>
  );
}

function ContactFields({ index }: { index: number }) {
  const copy = useHajjPackageCopy();
  const prefix = `companions.${index}`;
  return (
    <>
      <TravellerEmailField index={index} />
      <PackageInput
        path={`${prefix}.phone`}
        label={copy('fields.phone')}
        type="tel"
        autoComplete="off"
        dir="ltr"
      />
    </>
  );
}

/** "Controleer" while a field of this traveller is refused, "Compleet" when nothing is missing. */
function CardStatus({ prefix, index }: { prefix: string; index: number }) {
  const { view, form, errors, token } = usePackageForm();
  const copy = useHajjPackageCopy();
  const isRefused = Object.keys(errors).some((path) => path.startsWith(`${prefix}.`));
  if (isRefused) {
    return (
      <span className={`${STATUS_BADGE} bg-red-100 text-red-800`}>{copy('travellers.check')}</span>
    );
  }
  return isTravellerComplete({ view, form, token, copy }, index) ? (
    <span className={`${STATUS_BADGE} bg-green-100 text-green-800`}>
      {copy('travellers.complete')}
    </span>
  ) : null;
}

export default function TravellerCard({ index }: { index: number }) {
  const { view, form, errors, failure } = usePackageForm();
  const copy = useHajjPackageCopy();
  const traveller = form.companions[index]!;
  const stored = view.persons.find((person) => person.id === traveller.id);
  const titleId = `hajj-traveller-${traveller.key}`;
  const prefix = `companions.${index}`;
  const number = index + 1;
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 border-t border-[var(--hajj-line)] pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={titleId} className={CARD_TITLE_PERSON}>
          {copy('travellers.name', { number })}
        </h3>
        <CardStatus prefix={prefix} index={index} />
      </div>
      {failure && errors[`${prefix}.passport_number`] && (
        <p role="alert" className={FAILURE_BOX}>
          {failure}
        </p>
      )}
      <KindFields prefix={prefix} />
      <PassportNameFields index={index} />
      <PersonFields prefix={prefix} stored={stored} />
      <ContactFields index={index} />
      <PackageDocuments
        prefix={prefix}
        personKey={traveller.key}
        stored={stored}
        travellerNumber={number}
      />
    </section>
  );
}
