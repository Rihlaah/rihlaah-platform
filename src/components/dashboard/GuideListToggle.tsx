'use client';

import { useTranslations } from 'next-intl';

import { dutchText } from '@/lib/i18n/dutch-text';

// Card #703: the Dutch text stays exported for screens that are not translated
// yet; the components below show it in the active language.
const dutchGuideList = dutchText('trips.guideListToggle');
export const GUIDE_LIST_TOGGLE_LABEL = dutchGuideList('label');
export const GUIDE_LIST_TOGGLE_EXPLANATION = dutchGuideList('explanation');

interface GuideListToggleProps {
  extraName: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function GuideListToggle({ extraName, checked, onChange }: GuideListToggleProps) {
  const translate = useTranslations('trips.guideListToggle');
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      aria-label={`${translate('label')}: ${extraName || translate('extraFallback')}`}
      className="h-4 w-4 cursor-pointer accent-yellow-400"
    />
  );
}

export function GuideListExplanation() {
  const translate = useTranslations('trips.guideListToggle');
  return <p className="text-sm text-gray-500">{translate('explanation')}</p>;
}

export function GuideListReadValue({ value }: { value: boolean | undefined }) {
  const translate = useTranslations('trips.guideListToggle');
  return (
    <span className="text-gray-600">{value === true ? translate('yes') : translate('no')}</span>
  );
}
