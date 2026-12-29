'use client';

import { useTranslations } from 'next-intl';

import SpokenLanguagesSelect from '@/components/forms/SpokenLanguagesSelect';

import { useSpokenLanguageOptions } from './SpokenLanguagesOptions';

import type { PilgrimFormData } from './CompleteProfilePilgrimCard';

interface SpokenLanguagesSectionProps {
  pilgrimId: string;
  pilgrimData: PilgrimFormData;
  /** The organisation's button colour, the border of every complete-profile select. */
  borderColor?: string;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
}

/** Card #735: required multi-select per person; the first chosen language is the main one. */
export default function SpokenLanguagesSection({
  pilgrimId,
  pilgrimData,
  borderColor,
  onUpdate,
}: SpokenLanguagesSectionProps) {
  const translate = useTranslations('public.completeProfile.spokenLanguages');
  const options = useSpokenLanguageOptions();
  const selectId = `spoken-languages-${pilgrimId}`;
  const error = pilgrimData.spokenLanguagesError;

  const handleChange = (list: string[]) => {
    onUpdate(pilgrimId, 'spokenLanguages', list);
    if (error) {
      onUpdate(pilgrimId, 'spokenLanguagesError', null);
    }
  };

  return (
    <div data-testid={`spoken-languages-section-${pilgrimId}`}>
      <h3 className="mb-4 text-lg font-semibold text-gray-900">{translate('title')}</h3>
      <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
        <label htmlFor={selectId} className="text-base font-medium text-gray-700 lg:pt-3">
          {translate('label')} *
        </label>
        <div>
          <SpokenLanguagesSelect
            id={selectId}
            options={options}
            value={pilgrimData.spokenLanguages ?? []}
            emptyLabel={translate('empty')}
            invalid={Boolean(error)}
            borderColor={borderColor}
            hint={translate('mainHint')}
            onChange={handleChange}
          />
          {error && (
            <p role="alert" className="mt-1 text-sm text-red-600" data-testid={`${selectId}-error`}>
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
