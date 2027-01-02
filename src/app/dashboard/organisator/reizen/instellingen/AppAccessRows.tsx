'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';

import { parseAccessDays, stepAccessDays } from '@/lib/helpers/app-access-setting';

import SettingRow from './SettingRow';
import Stepper from './Stepper';

import type { AppAccessDraft } from '@/lib/helpers/app-access-setting';
import type { DefaultAppAccessMode } from '@/lib/types/app-access';

const MODES: readonly DefaultAppAccessMode[] = ['after_deposit', 'days_before'];

interface AccessRowProps {
  draft: AppAccessDraft<DefaultAppAccessMode>;
  disabled: boolean;
  onChange: (draft: AppAccessDraft<DefaultAppAccessMode>) => void;
}

function DaysRow({ draft, disabled, onChange }: AccessRowProps) {
  const translate = useTranslations('trips.settings.appAccess');
  const id = useId();
  const label = translate('days');
  const isInvalid = parseAccessDays(draft.days) === null;
  return (
    <SettingRow label={label} htmlFor={id}>
      <div>
        <Stepper
          label={label}
          disabled={disabled}
          invalid={isInvalid}
          onStep={(direction) =>
            onChange({ ...draft, days: stepAccessDays(draft.days, direction) })
          }
        >
          <input
            id={id}
            type="text"
            inputMode="numeric"
            value={draft.days}
            disabled={disabled}
            onChange={(event) => onChange({ ...draft, days: event.target.value })}
            aria-invalid={isInvalid}
            aria-describedby={isInvalid ? `${id}-error` : undefined}
            className="w-16 bg-transparent text-center font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-500"
          />
        </Stepper>
        {isInvalid && (
          <p id={`${id}-error`} className="mt-1 max-w-60 text-sm text-red-600">
            {translate('daysInvalid')}
          </p>
        )}
      </div>
    </SettingRow>
  );
}

/** When pilgrims get into the app, and for the "days before" choice how many days. */
export default function AppAccessRows(props: AccessRowProps) {
  const translate = useTranslations('trips.settings.appAccess');
  const id = useId();
  const { draft, disabled, onChange } = props;
  return (
    <>
      <SettingRow label={translate('title')} htmlFor={id}>
        <select
          id={id}
          value={draft.mode}
          disabled={disabled}
          onChange={(event) =>
            onChange({ ...draft, mode: event.target.value as DefaultAppAccessMode })
          }
          className="h-14 w-full max-w-lg rounded-lg border border-gray-400 bg-white px-4 text-gray-900 focus-visible:ring-2 focus-visible:ring-yellow-500 focus-visible:outline-none sm:w-auto sm:min-w-80"
        >
          {MODES.map((mode) => (
            <option key={mode} value={mode}>
              {translate(`mode.${mode}`)}
            </option>
          ))}
        </select>
      </SettingRow>
      {draft.mode === 'days_before' && <DaysRow {...props} />}
    </>
  );
}
