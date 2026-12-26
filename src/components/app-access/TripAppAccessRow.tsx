'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  type AppAccessDraft,
  appAccessDraftOf,
  type AppAccessSetting,
  readAppAccessDraft,
} from '@/lib/helpers/app-access-setting';
import { tripService } from '@/lib/repositories/trip-repository';
import ConfirmationModal from '@/components/modals/ConfirmationModal';

import AppAccessFields from './AppAccessFields';

import type { Translate } from '@/lib/i18n/translate';
import type { Trip } from '@/lib/types';
import type { AppAccessMode, AppAccessPreview } from '@/lib/types/app-access';

const TRIP_MODES: readonly AppAccessMode[] = ['after_deposit', 'days_before', 'off'];

async function fetchPreview(
  tripId: string,
  { mode, daysBefore }: AppAccessSetting,
): Promise<AppAccessPreview> {
  const query = new URLSearchParams({ mode, days: String(daysBefore) });
  const response = await fetch(`/api/trips/${tripId}/app-access-preview?${query}`);
  if (!response.ok) {
    throw new Error(`Preview answered HTTP ${response.status}`);
  }
  return (await response.json()) as AppAccessPreview;
}

function describeEffect(preview: AppAccessPreview, translate: Translate): string {
  const { mailAccounts, losingPilgrims, regainingPilgrims } = preview;
  const sentences = [
    { count: mailAccounts, text: translate('mails', { count: mailAccounts }) },
    { count: losingPilgrims, text: translate('losing', { count: losingPilgrims }) },
    { count: regainingPilgrims, text: translate('regaining', { count: regainingPilgrims }) },
  ]
    .filter(({ count }) => count > 0)
    .map(({ text }) => text);
  const effect = sentences.length > 0 ? sentences : [translate('noEffect')];
  return [...effect, translate('proceed')].join(' ');
}

interface PendingChange {
  setting: AppAccessSetting;
  preview: AppAccessPreview;
}

type AccessTrip = Pick<Trip, 'id' | 'app_access_mode' | 'show_schedule_days_before_departure'>;

/** One task at a time, with the message to show when it fails. */
function useReportedTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (failure: string, task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (cause: unknown) {
      console.error('[trip-app-access]', cause);
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, clearError: () => setError(null), run };
}

function useTripAppAccess(trip: AccessTrip, onSaved: () => Promise<void>) {
  const translate = useTranslations('trips.settings.appAccess');
  // Null: nothing was changed here, so the stored setting shows.
  const [edited, setEdited] = useState<AppAccessDraft | null>(null);
  const [pending, setPending] = useState<PendingChange | null>(null);
  const { busy, error, clearError, run } = useReportedTask();

  const draft: AppAccessDraft = edited ?? appAccessDraftOf(trip);
  const setting = readAppAccessDraft(draft, trip.show_schedule_days_before_departure);

  const askConfirmation = () =>
    run(translate('previewFailed'), async () => {
      if (setting) {
        setPending({ setting, preview: await fetchPreview(trip.id, setting) });
      }
    });

  const save = () =>
    run(translate('saveFailed'), async () => {
      if (!pending) {
        return;
      }
      await tripService.updateSettings(trip.id, {
        app_access_mode: pending.setting.mode,
        show_schedule_days_before_departure: pending.setting.daysBefore,
      });
      await onSaved();
      setPending(null);
      setEdited(null);
    });

  const cancel = () => {
    setPending(null);
    clearError();
  };

  return {
    draft,
    setEdited,
    pending,
    busy,
    error,
    canSave: edited !== null && setting !== null && !busy,
    askConfirmation,
    save,
    cancel,
  };
}

interface TripAppAccessRowProps {
  trip: AccessTrip;
  /** After the setting was stored: applies the rule to the pilgrims and reloads the trip. */
  onSaved: () => Promise<void>;
}

/**
 * Card #825: unlike the settings around it, this one is stored only after "Opslaan" and a
 * confirmation, because it can send mails or take access away.
 */
export default function TripAppAccessRow({ trip, onSaved }: TripAppAccessRowProps) {
  const translate = useTranslations('trips.settings.appAccess');
  const translateCommon = useTranslations('common');
  const access = useTripAppAccess(trip, onSaved);
  return (
    <div className="border-b border-[#c2c2c2] pb-4 text-lg">
      <AppAccessFields
        modes={TRIP_MODES}
        draft={access.draft}
        disabled={access.busy}
        onChange={access.setEdited}
      />
      {access.error && !access.pending && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {access.error}
        </p>
      )}
      <button
        type="button"
        onClick={() => void access.askConfirmation()}
        disabled={!access.canSave}
        className="mt-3 rounded-lg bg-yellow-400 px-6 py-2 text-base font-medium text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {translateCommon('actions.save')}
      </button>
      <ConfirmationModal
        isOpen={access.pending !== null}
        title={translate('confirmTitle')}
        message={access.pending ? describeEffect(access.pending.preview, translate) : ''}
        confirmButtonText={translateCommon('actions.save')}
        cancelButtonText={translateCommon('actions.cancel')}
        onConfirm={() => void access.save()}
        onCancel={access.cancel}
        isLoading={access.busy}
        destructive={(access.pending?.preview.losingPilgrims ?? 0) > 0}
        errorMessage={access.error}
      />
    </div>
  );
}
