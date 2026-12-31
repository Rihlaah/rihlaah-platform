'use client';

import { countryOptions } from '@/lib/services/hajj-package/page/package-countries';
import { readField } from '@/lib/services/hajj-package/page/package-form';
import { FIELD_WARNING } from '@/lib/utils/hajj-registration-ui';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import { PackageInput, PackageSelect } from './PackageFields';

import type { HajjPackagePerson } from '@/lib/services/hajj-package/package-types';

interface PersonFieldsProps {
  /** "main_applicant" or "companions.N". */
  prefix: string;
  /** What the server has of this person; nothing for a new traveller. */
  stored?: HajjPackagePerson;
}

export function roomTypeOption(roomType: string, label: (count: number) => string) {
  return { value: roomType, label: label(Number.parseInt(roomType, 10)) };
}

export function PassportWarning({ prefix, stored }: PersonFieldsProps) {
  const { form } = usePackageForm();
  const copy = useHajjPackageCopy();
  // The server judges the date it knows; a changed date is judged again after saving.
  const isUnchanged =
    readField(form, `${prefix}.passport_expiry_date`) === (stored?.passport_expiry_date ?? '');
  if (stored?.passport_valid !== false || !isUnchanged) {
    return null;
  }
  return <p className={FIELD_WARNING}>{copy('passportWarning')}</p>;
}

export function PersonRoomType({ prefix }: PersonFieldsProps) {
  const { view, form } = usePackageForm();
  const copy = useHajjPackageCopy();
  const chosen = view.packages.find((option) => option.id === view.registration.package_id);
  if (!form.room_per_person || !chosen?.room_types.length) {
    return null;
  }
  return (
    <PackageSelect
      path={`${prefix}.room_type`}
      label={copy('rooms.common')}
      placeholder={copy('fields.choose')}
      options={chosen.room_types.map((roomType) =>
        roomTypeOption(roomType, (count) => copy('rooms.type', { count })),
      )}
    />
  );
}

/** Date of birth, nationality, passport expiry and room of one person. */
export default function PersonFields({ prefix, stored }: PersonFieldsProps) {
  const { form } = usePackageForm();
  const copy = useHajjPackageCopy();
  const locale = useAppLocale();
  const nationality = readField(form, `${prefix}.nationality`);
  return (
    <>
      <PackageInput
        path={`${prefix}.date_of_birth`}
        label={copy('fields.date_of_birth')}
        type="date"
      />
      <PackageSelect
        path={`${prefix}.nationality`}
        label={copy('fields.nationality')}
        placeholder={copy('fields.choose')}
        options={countryOptions(locale, nationality)}
      />
      <PackageInput
        path={`${prefix}.passport_expiry_date`}
        label={copy('fields.passport_expiry_date')}
        type="date"
      />
      <PassportWarning prefix={prefix} stored={stored} />
      <PersonRoomType prefix={prefix} />
    </>
  );
}
