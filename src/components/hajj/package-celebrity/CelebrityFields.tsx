'use client';

import { countryOptions } from '@/lib/services/hajj-package/page/package-countries';
import { readField } from '@/lib/services/hajj-package/page/package-form';
import { nationalityOptions } from '@/lib/services/hajj-package/page/package-nationalities';
import {
  storedDateOf,
  TYPED_DATE_LENGTH,
  typedDateOf,
  withDateDashes,
} from '@/lib/services/hajj-package/page/package-typed-dates';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import { FieldFrame, PackageSelect } from '../package/PackageFields';
import { PassportWarning } from '../package/PersonFields';

import type { HajjPackagePerson } from '@/lib/services/hajj-package/package-types';

/** A date typed as dd-mm-jjjj; the form holds it as the ISO date the server takes. */
export function DateField({ path, label }: { path: string; label: string }) {
  const { form, set } = usePackageForm();
  const copy = useHajjPackageCopy();
  return (
    <FieldFrame path={path} label={label}>
      {(control) => (
        <input
          {...control}
          type="text"
          inputMode="numeric"
          dir="ltr"
          autoComplete="off"
          maxLength={TYPED_DATE_LENGTH}
          placeholder={copy('celebrity.dates.placeholder')}
          value={typedDateOf(readField(form, path))}
          onChange={(event) => {
            const { inputType = '' } = event.nativeEvent as InputEvent;
            set(path, storedDateOf(withDateDashes(event.target.value, inputType)));
          }}
        />
      )}
    </FieldFrame>
  );
}

/** The nationalities as words in Dutch; the other languages have the country names. */
function NationalityField({ path }: { path: string }) {
  const { form } = usePackageForm();
  const copy = useHajjPackageCopy();
  const locale = useAppLocale();
  const stored = readField(form, path);
  const options = locale === 'nl' ? nationalityOptions(stored) : countryOptions(locale, stored);
  return (
    <PackageSelect
      path={path}
      label={copy('fields.nationality')}
      placeholder={copy('celebrity.prompts.nationality')}
      options={options}
    />
  );
}

/** Date of birth and nationality of one person. */
export function BirthFields({ prefix }: { prefix: string }) {
  const copy = useHajjPackageCopy();
  return (
    <>
      <DateField path={`${prefix}.date_of_birth`} label={copy('fields.date_of_birth')} />
      <NationalityField path={`${prefix}.nationality`} />
    </>
  );
}

export function ExpiryField({ prefix, stored }: { prefix: string; stored?: HajjPackagePerson }) {
  const copy = useHajjPackageCopy();
  return (
    <>
      <DateField
        path={`${prefix}.passport_expiry_date`}
        label={copy('fields.passport_expiry_date')}
      />
      <PassportWarning prefix={prefix} stored={stored} />
    </>
  );
}
