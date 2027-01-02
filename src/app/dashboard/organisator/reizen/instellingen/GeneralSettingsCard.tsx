'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';

import { stepPaymentReminderDays } from '@/lib/helpers/payment-reminder-days';

import AppAccessRows from './AppAccessRows';
import CountRow from './CountRow';
import SettingRow from './SettingRow';
import SettingsCard from './SettingsCard';

import type { SettingsDraft } from './settings-draft';

const MAX_GROUP_SIZE = 100;
const MAX_DAYS_AFTER_TRIP = 365;

interface GeneralSettingsCardProps {
  draft: SettingsDraft;
  disabled: boolean;
  onChange: (patch: Partial<SettingsDraft>) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function CountRows({ draft, disabled, onChange }: GeneralSettingsCardProps) {
  const translate = useTranslations('trips.settings');
  return (
    <>
      <CountRow
        label={translate('maxGroupSize')}
        value={draft.maxGroupSize}
        disabled={disabled}
        onStep={(step) =>
          onChange({ maxGroupSize: clamp(draft.maxGroupSize + step, 1, MAX_GROUP_SIZE) })
        }
      />
      <CountRow
        label={translate('defaults.paymentReminder')}
        shortLabel={translate('paymentReminderShort')}
        value={draft.paymentReminderDays}
        disabled={disabled}
        onStep={(step) =>
          onChange({
            paymentReminderDays: stepPaymentReminderDays(draft.paymentReminderDays, step),
          })
        }
      />
      <CountRow
        label={translate('defaults.surveyDays')}
        value={draft.surveyDays}
        disabled={disabled}
        onStep={(step) =>
          onChange({ surveyDays: clamp(draft.surveyDays + step, 0, MAX_DAYS_AFTER_TRIP) })
        }
      />
      <CountRow
        label={translate('defaults.appStopDays')}
        hint={translate('appAccessHint')}
        value={draft.appStopDays}
        disabled={disabled}
        onStep={(step) =>
          onChange({ appStopDays: clamp(draft.appStopDays + step, 0, MAX_DAYS_AFTER_TRIP) })
        }
      />
    </>
  );
}

export default function GeneralSettingsCard(props: GeneralSettingsCardProps) {
  const translate = useTranslations('trips.settings');
  const notifyId = useId();
  const { draft, disabled, onChange } = props;
  return (
    <SettingsCard title={translate('defaults.generalTitle')}>
      <div className="mt-4">
        <CountRows {...props} />
        <AppAccessRows
          draft={draft.access}
          disabled={disabled}
          onChange={(access) => onChange({ access })}
        />
        <SettingRow label={translate('notifyOnScheduleChange')} htmlFor={notifyId}>
          <input
            id={notifyId}
            type="checkbox"
            checked={draft.notifyOnScheduleChange}
            disabled={disabled}
            onChange={(event) => onChange({ notifyOnScheduleChange: event.target.checked })}
            className="h-7 w-7 accent-amber-700"
          />
        </SettingRow>
      </div>
    </SettingsCard>
  );
}
