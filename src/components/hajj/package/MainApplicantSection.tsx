'use client';

import { countryOptions } from '@/lib/services/hajj-package/page/package-countries';
import { ADDRESS_FIELDS, EMERGENCY_FIELDS } from '@/lib/services/hajj-package/page/package-form';
import { personName } from '@/lib/services/hajj-package/page/package-missing';
import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_PERSON, CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import PackageDocuments from './PackageDocuments';
import { PackageInput, PackageSelect } from './PackageFields';
import PersonFields from './PersonFields';

import type { HajjPackagePerson } from '@/lib/services/hajj-package/package-types';

const ADDRESS_AUTOCOMPLETE: Record<(typeof ADDRESS_FIELDS)[number], string> = {
  street: 'address-line1',
  house_number: 'address-line2',
  postal_code: 'postal-code',
  city: 'address-level2',
  country_code: 'country',
};

/** What the organization already has; the customer changes it through the organization. */
function KnownDetails({ main }: { main?: HajjPackagePerson }) {
  const { view } = usePackageForm();
  const copy = useHajjPackageCopy();
  const { contact } = view.registration;
  const rows = [
    [copy('main.name'), main ? personName(main, '') : ''],
    [copy('main.email'), contact.email],
    [copy('main.phone'), contact.phone],
    [copy('fields.gender'), main?.gender ? copy(`genders.${main.gender}`) : ''],
  ].filter(([, value]) => value);
  return (
    <div>
      <dl className="grid gap-x-6 gap-y-1 md:grid-cols-[30%_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-bold">{label}</dt>
            <dd className="min-w-0 break-words text-[var(--hajj-ink)]">
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-sm">{copy('main.knownHint')}</p>
    </div>
  );
}

function AddressFields() {
  const { form } = usePackageForm();
  const copy = useHajjPackageCopy();
  const locale = useAppLocale();
  return (
    <>
      <h3 className={CARD_TITLE_PERSON}>{copy('address.title')}</h3>
      {ADDRESS_FIELDS.map((field) =>
        field === 'country_code' ? (
          <PackageSelect
            key={field}
            path={`address.${field}`}
            label={copy(`address.${field}`)}
            autoComplete={ADDRESS_AUTOCOMPLETE[field]}
            options={countryOptions(locale, form.address.country_code)}
          />
        ) : (
          <PackageInput
            key={field}
            path={`address.${field}`}
            label={copy(`address.${field}`)}
            autoComplete={ADDRESS_AUTOCOMPLETE[field]}
          />
        ),
      )}
    </>
  );
}

function EmergencyFields() {
  const copy = useHajjPackageCopy();
  return (
    <>
      <h3 className={CARD_TITLE_PERSON}>{copy('emergency.title')}</h3>
      {EMERGENCY_FIELDS.map((field) => (
        <PackageInput
          key={field}
          path={`emergency.${field}`}
          label={copy(`emergency.${field}`)}
          type={field === 'phone' ? 'tel' : 'text'}
          autoComplete="off"
        />
      ))}
    </>
  );
}

/** The person who registered: what is known, and what is still asked of them. */
export default function MainApplicantSection() {
  const { view } = usePackageForm();
  const copy = useHajjPackageCopy();
  const main = view.persons.find((person) => person.is_main_applicant);
  return (
    <section className={`${PANEL_CARD} flex flex-col gap-4`} aria-labelledby="hajj-package-main">
      <h2 id="hajj-package-main" className={CARD_TITLE_SECTION}>
        {copy('main.title')}
      </h2>
      <KnownDetails main={main} />
      <PackageInput
        path="main_applicant.passport_number"
        label={copy('fields.passport_number')}
        autoComplete="off"
        dir="ltr"
      />
      <PersonFields prefix="main_applicant" stored={main} />
      <PackageInput
        path="main_applicant.nusuk_account_email"
        label={copy('main.nusukEmail')}
        type="email"
        autoComplete="off"
        dir="ltr"
      />
      <AddressFields />
      <EmergencyFields />
      <PackageDocuments prefix="main_applicant" personKey={main?.id ?? 'main'} stored={main} />
    </section>
  );
}
