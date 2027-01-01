'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  type AppAccessDraft,
  appAccessDraftOf,
  readAppAccessDraft,
} from '@/lib/helpers/app-access-setting';
import {
  PAYMENT_REMINDER_DAYS_ERROR,
  paymentReminderDaysOrDefault,
  stepPaymentReminderDays,
  validatePaymentReminderDays,
} from '@/lib/helpers/payment-reminder-days';
import { DEFAULT_FIRST_NIGHT_CUTOFF, firstNightCutoff } from '@/lib/utils/hotel-night';
import AppAccessFields from '@/components/app-access/AppAccessFields';
import { useTripSettings, useUpdateTripSettings } from '@/hooks/queries/useSettings';

import type { Translate } from '@/lib/i18n/translate';
import type { TripSettings } from '@/lib/types';
import type { DefaultAppAccessMode } from '@/lib/types/app-access';

interface TripSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  onSettingsUpdated?: () => void;
}

// --- Custom hook ---

type DefaultAccessDraft = AppAccessDraft<DefaultAppAccessMode>;

interface TripSettingsStateResult {
  settings: TripSettings | null;
  accessDraft: DefaultAccessDraft | null;
  setAccessDraft: (draft: DefaultAccessDraft) => void;
  canSave: boolean;
  loading: boolean;
  saving: boolean;
  error: string | null;
  handleSave: () => Promise<void>;
  handleMaxGroepsgrootteChange: (delta: number) => void;
  handleToggleChange: (field: keyof TripSettings) => void;
  handleDaysChange: (field: keyof TripSettings, delta: number) => void;
  handlePaymentReminderDaysChange: (delta: number) => void;
  handleFirstNightCutoffChange: (cutoff: string) => void;
}

interface UseTripSettingsStateParams {
  isOpen: boolean;
  organizationId: string;
  onClose: () => void;
  onSettingsUpdated?: () => void;
}

interface SaveHandlerParams {
  settings: TripSettings | null;
  accessDraft: DefaultAccessDraft | null;
  updateSettings: ReturnType<typeof useUpdateTripSettings>;
  setSaveError: (msg: string | null) => void;
  translate: Translate;
  onClose: () => void;
  onSettingsUpdated?: () => void;
}

function saveErrorMessage(error: unknown, translate: Translate): string {
  if (error instanceof Error && error.message === PAYMENT_REMINDER_DAYS_ERROR) {
    return translate('paymentReminderInvalid');
  }
  return translate('saveError');
}

function buildSaveHandler({
  settings,
  accessDraft,
  updateSettings,
  setSaveError,
  translate,
  onClose,
  onSettingsUpdated,
}: SaveHandlerParams) {
  return async () => {
    if (!settings || !accessDraft) {
      return;
    }
    const paymentReminderDays = paymentReminderDaysOrDefault(
      settings.payment_reminder_days_before_departure,
    );
    const validationError = validatePaymentReminderDays(paymentReminderDays);
    if (validationError) {
      setSaveError(translate('paymentReminderInvalid'));
      return;
    }
    const appAccess = readAppAccessDraft(accessDraft, settings.show_schedule_days_before_departure);
    // The field itself says what is wrong, and the save button is off.
    if (!appAccess) {
      return;
    }
    setSaveError(null);
    try {
      await updateSettings.mutateAsync([
        settings.id,
        {
          max_group_size: settings.max_group_size,
          notify_on_schedule_change: settings.notify_on_schedule_change,
          app_access_mode: appAccess.mode,
          show_schedule_days_before_departure: appAccess.daysBefore,
          send_survey_days_after_trip: settings.send_survey_days_after_trip,
          auto_deactivate_pilgrims_days_after_trip:
            settings.auto_deactivate_pilgrims_days_after_trip,
          payment_reminder_days_before_departure: paymentReminderDays,
          first_night_cutoff_time: firstNightCutoff(settings.first_night_cutoff_time),
        },
      ]);
      onSettingsUpdated?.();
      onClose();
    } catch (error: unknown) {
      setSaveError(saveErrorMessage(error, translate));
    }
  };
}

interface SettingsMutators {
  handleMaxGroepsgrootteChange: (delta: number) => void;
  handleToggleChange: (field: keyof TripSettings) => void;
  handleDaysChange: (field: keyof TripSettings, delta: number) => void;
  handlePaymentReminderDaysChange: (delta: number) => void;
  handleFirstNightCutoffChange: (cutoff: string) => void;
}

function buildSettingsMutators(
  settings: TripSettings | null,
  setSettings: (s: TripSettings) => void,
): SettingsMutators {
  const handleMaxGroepsgrootteChange = (delta: number) => {
    if (!settings) {
      return;
    }
    const newValue = Math.max(1, Math.min(100, settings.max_group_size + delta));
    setSettings({ ...settings, max_group_size: newValue });
  };

  const handleToggleChange = (field: keyof TripSettings) => {
    if (!settings) {
      return;
    }
    setSettings({ ...settings, [field]: !settings[field] });
  };

  const handleDaysChange = (field: keyof TripSettings, delta: number) => {
    if (!settings) {
      return;
    }
    const currentValue = settings[field] as number;
    const newValue = Math.max(0, Math.min(365, currentValue + delta));
    setSettings({ ...settings, [field]: newValue });
  };

  const handlePaymentReminderDaysChange = (delta: number) => {
    if (!settings) {
      return;
    }
    const next = stepPaymentReminderDays(settings.payment_reminder_days_before_departure, delta);
    setSettings({ ...settings, payment_reminder_days_before_departure: next });
  };

  const handleFirstNightCutoffChange = (cutoff: string) => {
    if (!settings) {
      return;
    }
    setSettings({ ...settings, first_night_cutoff_time: cutoff });
  };

  return {
    handleMaxGroepsgrootteChange,
    handleToggleChange,
    handleDaysChange,
    handlePaymentReminderDaysChange,
    handleFirstNightCutoffChange,
  };
}

function useTripSettingsState({
  isOpen,
  organizationId,
  onClose,
  onSettingsUpdated,
}: UseTripSettingsStateParams): TripSettingsStateResult {
  const translate = useTranslations('trips.settings');
  const settingsQuery = useTripSettings(organizationId);
  const updateSettings = useUpdateTripSettings(organizationId);

  // Local editable draft. Seeded from the cached query data and re-seeded each
  // time the modal reopens — mirrors the previous fetch-on-open behavior, which
  // discarded any unsaved local edits.
  const [settings, setSettings] = useState<TripSettings | null>(null);
  const [accessDraft, setAccessDraft] = useState<DefaultAccessDraft | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && settingsQuery.data) {
      setSettings(settingsQuery.data);
      setAccessDraft(appAccessDraftOf(settingsQuery.data));
    }
  }, [isOpen, settingsQuery.data]);

  const loadError = settingsQuery.error ? translate('loadError') : null;

  const handleSave = buildSaveHandler({
    settings,
    accessDraft,
    updateSettings,
    setSaveError,
    translate,
    onClose,
    onSettingsUpdated,
  });
  const mutators = buildSettingsMutators(settings, setSettings);

  return {
    settings,
    accessDraft,
    setAccessDraft,
    canSave:
      !settingsQuery.isLoading &&
      accessDraft !== null &&
      readAppAccessDraft(accessDraft, undefined) !== null,
    loading: settingsQuery.isLoading,
    saving: updateSettings.isPending,
    error: saveError ?? loadError,
    handleSave,
    ...mutators,
  };
}

// --- Icon sub-components ---

function MinusIcon() {
  return (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M12 6v6m0 0v6m0-6h6m-6 0H6"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}

// --- UI sub-components ---

interface NumberStepperProps {
  value: number;
  onDecrement: () => void;
  onIncrement: () => void;
  disabled: boolean;
  /** Accessible name of the setting, used for the -/+ button labels. */
  label?: string;
}

function NumberStepper({ value, onDecrement, onIncrement, disabled, label }: NumberStepperProps) {
  const translate = useTranslations('trips.settings');
  const buttonClass =
    'flex h-8 w-8 items-center justify-center rounded-full bg-yellow-400 text-gray-800 transition-colors hover:bg-yellow-500';
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={onDecrement}
        className={buttonClass}
        disabled={disabled}
        aria-label={label ? translate('decrease', { label }) : undefined}
      >
        <MinusIcon />
      </button>
      <span className="min-w-8 text-center text-lg font-semibold text-gray-800">{value}</span>
      <button
        type="button"
        onClick={onIncrement}
        className={buttonClass}
        disabled={disabled}
        aria-label={label ? translate('increase', { label }) : undefined}
      >
        <PlusIcon />
      </button>
    </div>
  );
}

interface SettingRowProps {
  label: string;
  hint?: string;
  /** The id of the row's input, so that the label names it. */
  htmlFor?: string;
  hasBorder: boolean;
  children: React.ReactNode;
}

function SettingRow({ label, hint, htmlFor, hasBorder, children }: SettingRowProps) {
  const borderClass = hasBorder ? 'border-b border-[#c2c2c2]' : '';
  const labelElement = (
    <label htmlFor={htmlFor} className="text-sm font-medium text-gray-700">
      {label}
    </label>
  );
  return (
    <div className={`flex items-center justify-between gap-4 pb-4 ${borderClass}`}>
      {hint ? (
        <div>
          {labelElement}
          <p className="mt-1 text-xs text-gray-500">{hint}</p>
        </div>
      ) : (
        labelElement
      )}
      {children}
    </div>
  );
}

interface ToggleButtonProps {
  isActive: boolean;
  onToggle: () => void;
  disabled: boolean;
}

function ToggleButton({ isActive, onToggle, disabled }: ToggleButtonProps) {
  const trackClass = `relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
    isActive ? 'bg-yellow-400' : 'bg-gray-200'
  }`;
  const thumbClass = `inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
    isActive ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-1 rtl:-translate-x-1'
  }`;
  return (
    <button type="button" onClick={onToggle} className={trackClass} disabled={disabled}>
      <span className={thumbClass} />
    </button>
  );
}

// --- Composed settings rows ---

interface FirstNightCutoffRowProps {
  settings: TripSettings;
  saving: boolean;
  onChange: (cutoff: string) => void;
}

// Card #854: a landing before this time starts the hotel nights the day before.
function FirstNightCutoffRow({ settings, saving, onChange }: FirstNightCutoffRowProps) {
  const translate = useTranslations('trips.settings');
  // Postgres answers HH:MM:SS; the field works in minutes.
  const cutoff = settings.first_night_cutoff_time?.slice(0, DEFAULT_FIRST_NIGHT_CUTOFF.length);
  return (
    <SettingRow
      label={translate('firstNightCutoff')}
      hint={translate('firstNightCutoffHint')}
      htmlFor="first-night-cutoff"
      hasBorder
    >
      <input
        id="first-night-cutoff"
        type="time"
        value={cutoff ?? DEFAULT_FIRST_NIGHT_CUTOFF}
        onChange={(e) => onChange(e.target.value)}
        disabled={saving}
        className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
      />
    </SettingRow>
  );
}

interface DaysSettingRowsProps {
  settings: TripSettings;
  saving: boolean;
  onDaysChange: (field: keyof TripSettings, delta: number) => void;
  onPaymentReminderDaysChange: (delta: number) => void;
}

function DaysSettingRows({
  settings,
  saving,
  onDaysChange,
  onPaymentReminderDaysChange,
}: DaysSettingRowsProps) {
  const translate = useTranslations('trips.settings');
  return (
    <>
      <SettingRow label={translate('surveyDays')} hasBorder>
        <NumberStepper
          value={settings.send_survey_days_after_trip}
          onDecrement={() => onDaysChange('send_survey_days_after_trip', -1)}
          onIncrement={() => onDaysChange('send_survey_days_after_trip', 1)}
          disabled={saving}
        />
      </SettingRow>

      <SettingRow label={translate('appAccessLabel')} hint={translate('appAccessHint')} hasBorder>
        <NumberStepper
          value={settings.auto_deactivate_pilgrims_days_after_trip ?? 14}
          onDecrement={() => onDaysChange('auto_deactivate_pilgrims_days_after_trip', -1)}
          onIncrement={() => onDaysChange('auto_deactivate_pilgrims_days_after_trip', 1)}
          disabled={saving}
        />
      </SettingRow>

      <SettingRow label={translate('paymentReminder')} hasBorder={false}>
        <NumberStepper
          value={paymentReminderDaysOrDefault(settings.payment_reminder_days_before_departure)}
          onDecrement={() => onPaymentReminderDaysChange(-1)}
          onIncrement={() => onPaymentReminderDaysChange(1)}
          disabled={saving}
          label={translate('paymentReminderShort')}
        />
      </SettingRow>
    </>
  );
}

interface GroupSettingRowsProps {
  settings: TripSettings;
  saving: boolean;
  onMaxGroepsgrootteChange: (delta: number) => void;
  onToggleChange: (field: keyof TripSettings) => void;
}

function GroupSettingRows({
  settings,
  saving,
  onMaxGroepsgrootteChange,
  onToggleChange,
}: GroupSettingRowsProps) {
  const translate = useTranslations('trips.settings');
  return (
    <>
      <SettingRow label={translate('maxGroupSize')} hasBorder>
        <NumberStepper
          value={settings.max_group_size}
          onDecrement={() => onMaxGroepsgrootteChange(-1)}
          onIncrement={() => onMaxGroepsgrootteChange(1)}
          disabled={saving}
        />
      </SettingRow>

      <SettingRow label={translate('notifyOnScheduleChange')} hasBorder>
        <ToggleButton
          isActive={settings.notify_on_schedule_change}
          onToggle={() => onToggleChange('notify_on_schedule_change')}
          disabled={saving}
        />
      </SettingRow>
    </>
  );
}

interface SettingsFormProps {
  settings: TripSettings;
  accessDraft: DefaultAccessDraft;
  onAccessChange: (draft: DefaultAccessDraft) => void;
  saving: boolean;
  onMaxGroepsgrootteChange: (delta: number) => void;
  onToggleChange: (field: keyof TripSettings) => void;
  onDaysChange: (field: keyof TripSettings, delta: number) => void;
  onPaymentReminderDaysChange: (delta: number) => void;
  onFirstNightCutoffChange: (cutoff: string) => void;
}

const DEFAULT_ACCESS_MODES: readonly DefaultAppAccessMode[] = ['after_deposit', 'days_before'];

function SettingsForm({
  settings,
  accessDraft,
  onAccessChange,
  saving,
  onMaxGroepsgrootteChange,
  onToggleChange,
  onDaysChange,
  onPaymentReminderDaysChange,
  onFirstNightCutoffChange,
}: SettingsFormProps) {
  const translate = useTranslations('trips.settings');
  return (
    <div className="space-y-6">
      <GroupSettingRows
        settings={settings}
        saving={saving}
        onMaxGroepsgrootteChange={onMaxGroepsgrootteChange}
        onToggleChange={onToggleChange}
      />

      <FirstNightCutoffRow
        settings={settings}
        saving={saving}
        onChange={onFirstNightCutoffChange}
      />

      <div className="border-b border-[#c2c2c2] pb-4 text-sm">
        <AppAccessFields
          modes={DEFAULT_ACCESS_MODES}
          draft={accessDraft}
          disabled={saving}
          hint={translate('appAccess.defaultHint')}
          onChange={onAccessChange}
        />
      </div>

      <DaysSettingRows
        settings={settings}
        saving={saving}
        onDaysChange={onDaysChange}
        onPaymentReminderDaysChange={onPaymentReminderDaysChange}
      />
    </div>
  );
}

// --- Modal chrome ---

interface ModalHeaderProps {
  onClose: () => void;
  saving: boolean;
}

function ModalHeader({ onClose, saving }: ModalHeaderProps) {
  const translate = useTranslations('trips.settings');
  return (
    <div className="mb-6 flex items-center justify-between">
      <h2 className="text-2xl font-bold text-yellow-400">{translate('title')}</h2>
      <button
        type="button"
        onClick={onClose}
        className="text-gray-400 transition-colors hover:text-gray-600"
        disabled={saving}
      >
        <CloseIcon />
      </button>
    </div>
  );
}

interface ModalFooterProps {
  onSave: () => void;
  saving: boolean;
  canSave: boolean;
}

function ModalFooter({ onSave, saving, canSave }: ModalFooterProps) {
  const translateCommon = useTranslations('common');
  return (
    <div className="mt-8 flex justify-center">
      <button
        type="button"
        onClick={onSave}
        disabled={saving || !canSave}
        className="rounded-lg bg-yellow-400 px-8 py-3 font-medium text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? translateCommon('status.saving') : translateCommon('actions.save')}
      </button>
    </div>
  );
}

function LoadingIndicator() {
  const translateCommon = useTranslations('common');
  return (
    <div className="flex items-center justify-center py-8">
      <div className="text-gray-600">{translateCommon('status.loading')}</div>
    </div>
  );
}

interface ErrorBannerProps {
  message: string;
}

function ErrorBanner({ message }: ErrorBannerProps) {
  return (
    <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="text-red-800">{message}</p>
    </div>
  );
}

// --- Modal body content ---

interface ModalBodyProps {
  loading: boolean;
  error: string | null;
  settings: TripSettings | null;
  accessDraft: DefaultAccessDraft | null;
  onAccessChange: (draft: DefaultAccessDraft) => void;
  saving: boolean;
  onMaxGroepsgrootteChange: (delta: number) => void;
  onToggleChange: (field: keyof TripSettings) => void;
  onDaysChange: (field: keyof TripSettings, delta: number) => void;
  onPaymentReminderDaysChange: (delta: number) => void;
  onFirstNightCutoffChange: (cutoff: string) => void;
}

function ModalBody({
  loading,
  error,
  settings,
  accessDraft,
  onAccessChange,
  saving,
  onMaxGroepsgrootteChange,
  onToggleChange,
  onDaysChange,
  onPaymentReminderDaysChange,
  onFirstNightCutoffChange,
}: ModalBodyProps) {
  if (loading) {
    return <LoadingIndicator />;
  }
  if (error) {
    return <ErrorBanner message={error} />;
  }
  if (!settings || !accessDraft) {
    return null;
  }
  return (
    <SettingsForm
      settings={settings}
      accessDraft={accessDraft}
      onAccessChange={onAccessChange}
      saving={saving}
      onMaxGroepsgrootteChange={onMaxGroepsgrootteChange}
      onToggleChange={onToggleChange}
      onDaysChange={onDaysChange}
      onPaymentReminderDaysChange={onPaymentReminderDaysChange}
      onFirstNightCutoffChange={onFirstNightCutoffChange}
    />
  );
}

interface ModalShellProps {
  onClose: () => void;
  children: React.ReactNode;
}

// The dimmed backdrop, which closes the modal, and the card on it.
function ModalShell({ onClose, children }: ModalShellProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20"
      onClick={onClose}
    >
      <div
        className="mx-4 w-full max-w-2xl rounded-lg bg-white p-8 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

// --- Main component ---

export default function TripSettingsModal({
  isOpen,
  onClose,
  organizationId,
  onSettingsUpdated,
}: TripSettingsModalProps) {
  const {
    settings,
    accessDraft,
    setAccessDraft,
    canSave,
    loading,
    saving,
    error,
    handleSave,
    handleMaxGroepsgrootteChange,
    handleToggleChange,
    handleDaysChange,
    handlePaymentReminderDaysChange,
    handleFirstNightCutoffChange,
  } = useTripSettingsState({ isOpen, organizationId, onClose, onSettingsUpdated });

  if (!isOpen) {
    return null;
  }

  return (
    <ModalShell onClose={onClose}>
      <ModalHeader onClose={onClose} saving={saving} />
      <ModalBody
        loading={loading}
        error={error}
        settings={settings}
        accessDraft={accessDraft}
        onAccessChange={setAccessDraft}
        saving={saving}
        onMaxGroepsgrootteChange={handleMaxGroepsgrootteChange}
        onToggleChange={handleToggleChange}
        onDaysChange={handleDaysChange}
        onPaymentReminderDaysChange={handlePaymentReminderDaysChange}
        onFirstNightCutoffChange={handleFirstNightCutoffChange}
      />
      <ModalFooter onSave={handleSave} saving={saving} canSave={canSave} />
    </ModalShell>
  );
}
