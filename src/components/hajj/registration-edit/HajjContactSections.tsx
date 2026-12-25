'use client';

import { useTranslations } from 'next-intl';

import { FieldGroup, TextField } from './EditFields';

import type {
  HajjEditSection,
  HajjEditValues,
} from '@/lib/services/hajj-registration-actions/edit-values';

const SECTION_FIELDS = [
  { section: 'contact', names: ['firstName', 'lastName', 'email', 'phone'] },
  { section: 'address', names: ['street', 'houseNumber', 'postalCode', 'city', 'countryCode'] },
  { section: 'emergency', names: ['name', 'phone', 'relationship'] },
] as const;

const INPUT_TYPES: Partial<Record<string, 'email' | 'tel'>> = { email: 'email', phone: 'tel' };

interface HajjContactSectionsProps {
  values: HajjEditValues;
  onChange: (values: HajjEditValues) => void;
}

/** Contact person, address and emergency contact. */
export default function HajjContactSections({ values, onChange }: HajjContactSectionsProps) {
  const translate = useTranslations('hajj.dashboard.edit');
  const changeField = (section: HajjEditSection, name: string, value: string) => {
    onChange({ ...values, [section]: { ...values[section], [name]: value } });
  };
  return (
    <>
      {SECTION_FIELDS.map(({ section, names }) => (
        <FieldGroup key={section} legend={translate(section)}>
          {names.map((name) => (
            <TextField
              key={name}
              label={translate(`fields.${name}`)}
              path={`${section}.${name}`}
              type={INPUT_TYPES[name]}
              value={values[section][name] ?? ''}
              onChange={(value) => changeField(section, name, value)}
            />
          ))}
        </FieldGroup>
      ))}
    </>
  );
}
