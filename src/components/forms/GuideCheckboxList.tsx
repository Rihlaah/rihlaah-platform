'use client';

import { useTranslations } from 'next-intl';

import { formatGuideName, toggleGuideId } from '@/lib/helpers/group-guides';

import type { GroupGuide } from '@/lib/types';

interface GuideCheckboxListProps {
  guides: GroupGuide[];
  selectedIds: string[];
  onChange: (selectedIds: string[]) => void;
  disabled?: boolean;
  legend?: string;
}

// Card #610: pick zero or more guides for a group (add and remove several).
export default function GuideCheckboxList({
  guides,
  selectedIds,
  onChange,
  disabled = false,
  legend,
}: GuideCheckboxListProps) {
  const translate = useTranslations('trips.guides.checkbox');
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1 block text-sm font-medium text-gray-700">
        {legend ?? translate('legend')}
      </legend>
      {guides.length === 0 ? (
        <p className="text-sm text-gray-500">{translate('empty')}</p>
      ) : (
        <ul className="max-h-60 space-y-1 overflow-auto border-b-2 border-yellow-400 py-2">
          {guides.map((guide) => (
            <li key={guide.id}>
              <label className="flex cursor-pointer items-center gap-2 px-3 py-1 text-gray-800">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(guide.id)}
                  onChange={() => onChange(toggleGuideId(selectedIds, guide.id))}
                  className="h-4 w-4 accent-yellow-500"
                />
                <span data-ph-mask>{formatGuideName(guide)}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
