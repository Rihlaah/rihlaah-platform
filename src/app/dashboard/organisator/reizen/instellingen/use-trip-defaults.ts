'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  PAYMENT_REMINDER_DAYS_ERROR,
  validatePaymentReminderDays,
} from '@/lib/helpers/payment-reminder-days';
import { useTripSettings, useUpdateTripSettings } from '@/hooks/queries/useSettings';

import { type SettingsDraft, settingsDraftOf, settingsUpdateOf } from './settings-draft';

type SaveErrorKey = 'saveError' | 'paymentReminderInvalid';

export type SaveState = { kind: 'saved' } | { kind: 'error'; message: string } | null;

/** The organization's settings, the edited copy of them and the save. */
export function useTripDefaults(organizationId: string) {
  const translate = useTranslations('trips.settings');
  const query = useTripSettings(organizationId);
  const update = useUpdateTripSettings(organizationId);
  const [edited, setEdited] = useState<SettingsDraft | null>(null);
  const [saveState, setSaveState] = useState<SaveState>(null);
  const row = query.data;
  const draft = edited ?? (row ? settingsDraftOf(row) : null);

  const change = (patch: Partial<SettingsDraft>) => {
    if (draft) {
      setEdited({ ...draft, ...patch });
      setSaveState(null);
    }
  };

  const fail = (key: SaveErrorKey) => setSaveState({ kind: 'error', message: translate(key) });

  const save = async () => {
    const values = row && draft ? settingsUpdateOf(draft, row) : null;
    // A field that cannot be read says so itself, and the save button is off.
    if (!row || !draft || !values) {
      return;
    }
    if (validatePaymentReminderDays(draft.paymentReminderDays)) {
      fail('paymentReminderInvalid');
      return;
    }
    setSaveState(null);
    try {
      await update.mutateAsync([row.id, values]);
      setSaveState({ kind: 'saved' });
    } catch (error: unknown) {
      const isReminder = error instanceof Error && error.message === PAYMENT_REMINDER_DAYS_ERROR;
      fail(isReminder ? 'paymentReminderInvalid' : 'saveError');
    }
  };

  return { query, row, draft, change, save, saving: update.isPending, saveState };
}
