'use client';

import { useTranslations } from 'next-intl';

interface HajjPartnerNamesFieldProps {
  names: string[];
  errors?: string[];
  onChange: (names: string[]) => void;
}

const BUTTON_CLASS = 'rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50';

export default function HajjPartnerNamesField({
  names,
  errors,
  onChange,
}: HajjPartnerNamesFieldProps) {
  const translate = useTranslations('hajj.seasonForm.partners');
  const common = useTranslations('common');
  const rename = (index: number, value: string) =>
    onChange(names.map((name, position) => (position === index ? value : name)));
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium text-gray-700">{translate('title')}</p>
      {names.map((name, index) => (
        <div key={index} className="flex gap-2">
          <input
            aria-label={translate('partner', { number: index + 1 })}
            value={name}
            onChange={(event) => rename(index, event.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2"
          />
          <button
            type="button"
            aria-label={translate('remove', { number: index + 1 })}
            onClick={() => onChange(names.filter((_, position) => position !== index))}
            className={BUTTON_CLASS}
          >
            {common('actions.delete')}
          </button>
        </div>
      ))}
      {errors?.map((message) => (
        <p key={message} className="text-sm text-red-700">
          {message}
        </p>
      ))}
      <button
        type="button"
        onClick={() => onChange([...names, ''])}
        className={`${BUTTON_CLASS} self-start`}
      >
        {translate('add')}
      </button>
    </div>
  );
}
