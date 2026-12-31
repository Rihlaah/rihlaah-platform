'use client';

import { countryOptions } from '@/lib/services/hajj-package/page/package-countries';
import { personName } from '@/lib/services/hajj-package/page/package-missing';
import { CH_MUTED_BOX, CH_SECTION_TITLE } from '@/lib/utils/celebrity-package-styles';
import { BLOCK_HEADING, PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import { PackageInput, PackageSelect } from '../package/PackageFields';
import { BirthFields, ExpiryField } from './CelebrityFields';
import CelebrityPhotos from './CelebrityPhotos';

import type { HajjPackagePerson } from '@/lib/services/hajj-package/package-types';

// The lengths the text fields of celebrityhajj.nl stop at.
const MAX = { name: 100, short: 30, text: 200, email: 254, passport: 24 } as const;

const ADDRESS = [
  { field: 'street', autoComplete: 'address-line1', maxLength: MAX.text },
  { field: 'house_number', autoComplete: 'address-line2', maxLength: MAX.short },
  { field: 'postal_code', autoComplete: 'postal-code', maxLength: MAX.short },
  { field: 'city', autoComplete: 'address-level2', maxLength: MAX.name },
] as const;

const EMERGENCY = [
  { field: 'name', type: 'text', maxLength: MAX.text },
  { field: 'phone', type: 'tel', maxLength: MAX.short },
  { field: 'relationship', type: 'text', maxLength: MAX.name },
] as const;

/** What the pre-registration already holds. */
function KnownDetails({ main }: { main?: HajjPackagePerson }) {
  const { view } = usePackageForm();
  const copy = useHajjPackageCopy();
  const { contact } = view.registration;
  const rows = [
    [copy('main.name'), main ? personName(main, '') : ''],
    [copy('fields.gender'), main?.gender ? copy(`genders.${main.gender}`) : ''],
    [copy('main.email'), contact.email],
    [copy('main.phone'), contact.phone],
  ].filter(([, value]) => value);
  return (
    <div className={CH_MUTED_BOX}>
      <h3 className={BLOCK_HEADING}>{copy('celebrity.main.known')}</h3>
      <dl className="mt-2 flex flex-col gap-2.5">
        {rows.map(([term, value]) => (
          <div key={term} className="grid gap-x-6 md:grid-cols-[30%_1fr]">
            <dt className="text-sm text-[var(--hajj-muted)]">{term}</dt>
            <dd className="font-medium break-words text-[var(--hajj-ink)]">
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function AddressFields() {
  const { form } = usePackageForm();
  const copy = useHajjPackageCopy();
  const locale = useAppLocale();
  return (
    <>
      {ADDRESS.map(({ field, ...input }) => (
        <PackageInput
          key={field}
          path={`address.${field}`}
          label={copy(`address.${field}`)}
          placeholder={copy(`celebrity.placeholders.${field}`)}
          {...input}
        />
      ))}
      <PackageSelect
        path="address.country_code"
        label={copy('address.country_code')}
        autoComplete="country"
        options={countryOptions(locale, form.address.country_code)}
      />
    </>
  );
}

function EmergencyFields() {
  const copy = useHajjPackageCopy();
  return (
    <>
      <h3 className={BLOCK_HEADING}>{copy('emergency.title')}</h3>
      {EMERGENCY.map(({ field, ...input }) => (
        <PackageInput
          key={field}
          path={`emergency.${field}`}
          label={copy(`emergency.${field}`)}
          placeholder={copy(`celebrity.placeholders.${field}`)}
          autoComplete="off"
          {...input}
        />
      ))}
    </>
  );
}

/** The person who registered: what is known, and what is still asked of them. */
export default function CelebrityApplicant() {
  const { view } = usePackageForm();
  const copy = useHajjPackageCopy();
  const main = view.persons.find((person) => person.is_main_applicant);
  const prefix = 'main_applicant';
  return (
    <section className="flex flex-col gap-4" aria-labelledby="hajj-package-main">
      <h2 id="hajj-package-main" className={CH_SECTION_TITLE}>
        {copy('main.title')}
      </h2>
      <KnownDetails main={main} />
      <div className={`${PANEL_CARD} flex flex-col gap-6`}>
        <PackageInput
          path={`${prefix}.passport_number`}
          label={copy('fields.passport_number')}
          placeholder={copy('celebrity.placeholders.passportNumber')}
          maxLength={MAX.passport}
          autoComplete="off"
          dir="ltr"
        />
        <BirthFields prefix={prefix} />
        <ExpiryField prefix={prefix} stored={main} />
        <AddressFields />
        <EmergencyFields />
        <h3 className={BLOCK_HEADING}>{copy('celebrity.main.account')}</h3>
        <PackageInput
          path={`${prefix}.nusuk_account_email`}
          label={copy('main.nusukEmail')}
          placeholder={copy('celebrity.placeholders.nusukEmail')}
          maxLength={MAX.email}
          type="email"
          autoComplete="off"
          dir="ltr"
        />
      </div>
      <CelebrityPhotos prefix={prefix} personKey={main?.id ?? 'main'} stored={main} />
    </section>
  );
}
