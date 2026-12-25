'use client';

import { useTranslations } from 'next-intl';

import { withPackage } from '@/lib/services/hajj-registration-actions/edit-values';
import { HAJJ_ROOM_TYPES } from '@/lib/validations/hajj-package.schema';

import { FieldGroup, SelectField, type SelectOption, TextField } from './EditFields';

import type { HajjPackage } from '@/lib/services/hajj-packages/hajj-package-types';
import type { HajjEditValues } from '@/lib/services/hajj-registration-actions/edit-values';

/** The room types of the chosen package, or all of them while none is chosen. */
function offeredRoomTypes(packages: readonly HajjPackage[], packageId: string) {
  return packages.find((item) => item.id === packageId)?.roomTypes ?? HAJJ_ROOM_TYPES;
}

export function useRoomTypeOptions(
  packages: readonly HajjPackage[],
  packageId: string,
): SelectOption[] {
  const translate = useTranslations('hajjSeasons.packages.roomTypes');
  const none = useTranslations('hajj.dashboard.edit');
  return [
    { value: '', label: none('noRoomType') },
    ...offeredRoomTypes(packages, packageId).map((type) => ({
      value: type,
      label: translate(type),
    })),
  ];
}

interface HajjPackageSectionProps {
  values: HajjEditValues;
  packages: readonly HajjPackage[];
  maxPersons: number;
  onChange: (values: HajjEditValues) => void;
}

/** 1 up to the maximum of the season; a stored number above it stays visible. */
function personCountOptions(maxPersons: number, chosen: string): SelectOption[] {
  const highest = Math.max(maxPersons, Number(chosen));
  return Array.from({ length: highest }, (_, index) => {
    const count = String(index + 1);
    return { value: count, label: count };
  });
}

export default function HajjPackageSection({
  values,
  packages,
  maxPersons,
  onChange,
}: HajjPackageSectionProps) {
  const translate = useTranslations('hajj.dashboard.edit');
  const roomTypeOptions = useRoomTypeOptions(packages, values.packageId);
  // A package that is no longer offered stays visible for the registration that has it.
  const choices = packages.filter((item) => item.isActive || item.id === values.packageId);
  return (
    <FieldGroup legend={translate('packageSection')}>
      <SelectField
        label={translate('package')}
        path="packageId"
        value={values.packageId}
        onChange={(id) => onChange(withPackage(values, id, offeredRoomTypes(packages, id)))}
        options={[
          { value: '', label: translate('noPackage') },
          ...choices.map((item) => ({ value: item.id, label: item.name })),
        ]}
      />
      <SelectField
        label={translate('reportedPersonCount')}
        path="reportedPersonCount"
        value={values.reportedPersonCount}
        onChange={(reportedPersonCount) => onChange({ ...values, reportedPersonCount })}
        options={[
          // The stored number can be changed but not taken away.
          ...(values.reportedPersonCount ? [] : [{ value: '', label: translate('notReported') }]),
          ...personCountOptions(maxPersons, values.reportedPersonCount),
        ]}
      />
      <SelectField
        label={translate('roomType')}
        path="roomType"
        value={values.roomType}
        onChange={(roomType) => onChange({ ...values, roomType })}
        options={roomTypeOptions}
      />
      <TextField
        label={translate('nusukReference')}
        path="nusukReference"
        value={values.nusukReference}
        onChange={(nusukReference) => onChange({ ...values, nusukReference })}
      />
    </FieldGroup>
  );
}
