'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';

import { Minus, Plus } from 'lucide-react';

import {
  type AppAccessDraft,
  parseAccessDays,
  stepAccessDays,
} from '@/lib/helpers/app-access-setting';

import type { AppAccessMode } from '@/lib/types/app-access';

const STEP_BUTTON_CLASS =
  'flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-gray-600 transition-colors hover:bg-gray-300 disabled:opacity-50';

interface DaysFieldProps {
  days: string;
  disabled: boolean;
  onChange: (days: string) => void;
}

function DaysField({ days, disabled, onChange }: DaysFieldProps) {
  const translate = useTranslations('trips.settings');
  const errorId = useId();
  const label = translate('appAccess.days');
  const isInvalid = parseAccessDays(days) === null;
  return (
    <div className="ms-7">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onChange(stepAccessDays(days, -1))}
          className={STEP_BUTTON_CLASS}
          disabled={disabled}
          aria-label={translate('decrease', { label })}
        >
          <Minus className="h-4 w-4" />
        </button>
        <input
          type="text"
          inputMode="numeric"
          dir="ltr"
          value={days}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          aria-label={label}
          aria-invalid={isInvalid}
          aria-describedby={isInvalid ? errorId : undefined}
          className={`w-16 rounded-lg border px-2 py-1 text-center text-lg font-semibold text-gray-800 ${
            isInvalid ? 'border-red-500' : 'border-gray-300'
          }`}
        />
        <button
          type="button"
          onClick={() => onChange(stepAccessDays(days, 1))}
          className={STEP_BUTTON_CLASS}
          disabled={disabled}
          aria-label={translate('increase', { label })}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
      {isInvalid && (
        <p id={errorId} className="mt-1 text-sm text-red-600">
          {translate('appAccess.daysInvalid')}
        </p>
      )}
    </div>
  );
}

interface AppAccessFieldsProps<Mode extends AppAccessMode> {
  modes: readonly Mode[];
  draft: AppAccessDraft<Mode>;
  disabled: boolean;
  hint?: string;
  onChange: (draft: AppAccessDraft<Mode>) => void;
}

/** Card #825: when pilgrims get into the app. Nothing is saved here. */
export default function AppAccessFields<Mode extends AppAccessMode>({
  modes,
  draft,
  disabled,
  hint,
  onChange,
}: AppAccessFieldsProps<Mode>) {
  const translate = useTranslations('trips.settings.appAccess');
  const groupId = useId();
  return (
    <div role="radiogroup" aria-labelledby={`${groupId}-title`} className="space-y-2">
      <p id={`${groupId}-title`} className="font-medium text-gray-700">
        {translate('title')}
      </p>
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
      {modes.map((mode) => (
        <label key={mode} className="flex cursor-pointer items-center gap-3 text-gray-700">
          <input
            type="radio"
            name={`${groupId}-mode`}
            checked={draft.mode === mode}
            disabled={disabled}
            onChange={() => onChange({ ...draft, mode })}
            className="h-4 w-4 text-yellow-400 focus:ring-yellow-400"
          />
          {translate(`mode.${mode as AppAccessMode}`)}
        </label>
      ))}
      {draft.mode === 'days_before' && (
        <DaysField
          days={draft.days}
          disabled={disabled}
          onChange={(days) => onChange({ ...draft, days })}
        />
      )}
    </div>
  );
}
