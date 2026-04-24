'use client';

import { useEffect, useState } from 'react';

import { tripSettingsService } from '@/lib/database';

import type { TripSettings } from '@/lib/types';

interface TripSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  organisatieId: string;
  onSettingsUpdated?: () => void;
}

// --- Custom hook ---

interface TripSettingsStateResult {
  settings: TripSettings | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  handleSave: () => Promise<void>;
  handleMaxGroepsgrootteChange: (delta: number) => void;
  handleToggleChange: (field: keyof TripSettings) => void;
  handleDaysChange: (field: keyof TripSettings, delta: number) => void;
}

interface UseTripSettingsStateParams {
  isOpen: boolean;
  organisatieId: string;
  onClose: () => void;
  onSettingsUpdated?: () => void;
}

interface SettingsLoaderParams {
  isOpen: boolean;
  organisatieId: string;
  setSettings: (s: TripSettings) => void;
  setLoading: (v: boolean) => void;
  setError: (msg: string | null) => void;
}

function useSettingsLoader({
  isOpen,
  organisatieId,
  setSettings,
  setLoading,
  setError,
}: SettingsLoaderParams) {
  useEffect(() => {
    if (!isOpen || !organisatieId) {
      return;
    }

    setLoading(true);
    setError(null);

    tripSettingsService
      .getOrCreate(organisatieId)
      .then(setSettings)
      .catch((loadError) => {
        console.error('Error loading trip settings:', loadError);
        setError('Er is een fout opgetreden bij het laden van de instellingen');
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, organisatieId]);
}

interface SaveHandlerParams {
  settings: TripSettings | null;
  setSaving: (v: boolean) => void;
  setError: (msg: string | null) => void;
  onClose: () => void;
  onSettingsUpdated?: () => void;
}

function buildSaveHandler({
  settings,
  setSaving,
  setError,
  onClose,
  onSettingsUpdated,
}: SaveHandlerParams) {
  return async () => {
    if (!settings) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await tripSettingsService.update(settings.id, {
        max_groepsgrootte: settings.max_groepsgrootte,
        pushbericht_reisschema_wijziging: settings.pushbericht_reisschema_wijziging,
        toon_reisschema_dagen_voor_vertrek: settings.toon_reisschema_dagen_voor_vertrek,
        stuur_survey_dagen_na_reis: settings.stuur_survey_dagen_na_reis,
        auto_deactiveer_pelgrims_dagen_na_reis: settings.auto_deactiveer_pelgrims_dagen_na_reis,
      });
      onSettingsUpdated?.();
      onClose();
    } catch (saveError) {
      console.error('Error saving trip settings:', saveError);
      setError('Er is een fout opgetreden bij het opslaan van de instellingen');
    } finally {
      setSaving(false);
    }
  };
}

function useTripSettingsState({
  isOpen,
  organisatieId,
  onClose,
  onSettingsUpdated,
}: UseTripSettingsStateParams): TripSettingsStateResult {
  const [settings, setSettings] = useState<TripSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useSettingsLoader({ isOpen, organisatieId, setSettings, setLoading, setError });

  const handleSave = buildSaveHandler({
    settings,
    setSaving,
    setError,
    onClose,
    onSettingsUpdated,
  });

  const handleMaxGroepsgrootteChange = (delta: number) => {
    if (!settings) {
      return;
    }
    const newValue = Math.max(1, Math.min(100, settings.max_groepsgrootte + delta));
    setSettings({ ...settings, max_groepsgrootte: newValue });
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

  return {
    settings,
    loading,
    saving,
    error,
    handleSave,
    handleMaxGroepsgrootteChange,
    handleToggleChange,
    handleDaysChange,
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
}

function NumberStepper({ value, onDecrement, onIncrement, disabled }: NumberStepperProps) {
  const buttonClass =
    'flex h-8 w-8 items-center justify-center rounded-full bg-yellow-400 text-gray-800 transition-colors hover:bg-yellow-500';
  return (
    <div className="flex items-center space-x-3">
      <button type="button" onClick={onDecrement} className={buttonClass} disabled={disabled}>
        <MinusIcon />
      </button>
      <span className="min-w-8 text-center text-lg font-semibold text-gray-800">{value}</span>
      <button type="button" onClick={onIncrement} className={buttonClass} disabled={disabled}>
        <PlusIcon />
      </button>
    </div>
  );
}

interface SettingRowProps {
  label: string;
  hasBorder: boolean;
  children: React.ReactNode;
}

function SettingRow({ label, hasBorder, children }: SettingRowProps) {
  const borderClass = hasBorder ? 'border-b border-[#c2c2c2]' : '';
  return (
    <div className={`flex items-center justify-between pb-4 ${borderClass}`}>
      <label className="text-sm font-medium text-gray-700">{label}</label>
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
    isActive ? 'translate-x-6' : 'translate-x-1'
  }`;
  return (
    <button type="button" onClick={onToggle} className={trackClass} disabled={disabled}>
      <span className={thumbClass} />
    </button>
  );
}

// --- Composed settings rows ---

interface DaysSettingRowsProps {
  settings: TripSettings;
  saving: boolean;
  onDaysChange: (field: keyof TripSettings, delta: number) => void;
}

function DaysSettingRows({ settings, saving, onDaysChange }: DaysSettingRowsProps) {
  return (
    <>
      <SettingRow label="Toon reisschema vanaf (dagen voor vertrek)" hasBorder>
        <NumberStepper
          value={settings.toon_reisschema_dagen_voor_vertrek}
          onDecrement={() => onDaysChange('toon_reisschema_dagen_voor_vertrek', -1)}
          onIncrement={() => onDaysChange('toon_reisschema_dagen_voor_vertrek', 1)}
          disabled={saving}
        />
      </SettingRow>

      <SettingRow label="Stuur survey aantal dagen na reis" hasBorder>
        <NumberStepper
          value={settings.stuur_survey_dagen_na_reis}
          onDecrement={() => onDaysChange('stuur_survey_dagen_na_reis', -1)}
          onIncrement={() => onDaysChange('stuur_survey_dagen_na_reis', 1)}
          disabled={saving}
        />
      </SettingRow>

      <SettingRow label="Auto deactiveer pelgrims (dagen na reis)" hasBorder={false}>
        <NumberStepper
          value={settings.auto_deactiveer_pelgrims_dagen_na_reis ?? 14}
          onDecrement={() => onDaysChange('auto_deactiveer_pelgrims_dagen_na_reis', -1)}
          onIncrement={() => onDaysChange('auto_deactiveer_pelgrims_dagen_na_reis', 1)}
          disabled={saving}
        />
      </SettingRow>
    </>
  );
}

interface SettingsFormProps {
  settings: TripSettings;
  saving: boolean;
  onMaxGroepsgrootteChange: (delta: number) => void;
  onToggleChange: (field: keyof TripSettings) => void;
  onDaysChange: (field: keyof TripSettings, delta: number) => void;
}

function SettingsForm({
  settings,
  saving,
  onMaxGroepsgrootteChange,
  onToggleChange,
  onDaysChange,
}: SettingsFormProps) {
  return (
    <div className="space-y-6">
      <SettingRow label="Maximale groepsgrootte" hasBorder>
        <NumberStepper
          value={settings.max_groepsgrootte}
          onDecrement={() => onMaxGroepsgrootteChange(-1)}
          onIncrement={() => onMaxGroepsgrootteChange(1)}
          disabled={saving}
        />
      </SettingRow>

      <SettingRow label="Pushbericht bij wijziging in reisschema" hasBorder>
        <ToggleButton
          isActive={settings.pushbericht_reisschema_wijziging}
          onToggle={() => onToggleChange('pushbericht_reisschema_wijziging')}
          disabled={saving}
        />
      </SettingRow>

      <DaysSettingRows settings={settings} saving={saving} onDaysChange={onDaysChange} />
    </div>
  );
}

// --- Modal chrome ---

interface ModalHeaderProps {
  onClose: () => void;
  saving: boolean;
}

function ModalHeader({ onClose, saving }: ModalHeaderProps) {
  return (
    <div className="mb-6 flex items-center justify-between">
      <h2 className="text-2xl font-bold text-yellow-400">Standaard instellingen voor reizen</h2>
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
  loading: boolean;
  saving: boolean;
  hasSettings: boolean;
}

function ModalFooter({ onSave, loading, saving, hasSettings }: ModalFooterProps) {
  return (
    <div className="mt-8 flex justify-center">
      <button
        type="button"
        onClick={onSave}
        disabled={loading || saving || !hasSettings}
        className="rounded-lg bg-yellow-400 px-8 py-3 font-medium text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? 'Opslaan...' : 'Opslaan'}
      </button>
    </div>
  );
}

function LoadingIndicator() {
  return (
    <div className="flex items-center justify-center py-8">
      <div className="text-gray-600">Laden...</div>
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
  saving: boolean;
  onMaxGroepsgrootteChange: (delta: number) => void;
  onToggleChange: (field: keyof TripSettings) => void;
  onDaysChange: (field: keyof TripSettings, delta: number) => void;
}

function ModalBody({
  loading,
  error,
  settings,
  saving,
  onMaxGroepsgrootteChange,
  onToggleChange,
  onDaysChange,
}: ModalBodyProps) {
  if (loading) {
    return <LoadingIndicator />;
  }
  if (error) {
    return <ErrorBanner message={error} />;
  }
  if (!settings) {
    return null;
  }
  return (
    <SettingsForm
      settings={settings}
      saving={saving}
      onMaxGroepsgrootteChange={onMaxGroepsgrootteChange}
      onToggleChange={onToggleChange}
      onDaysChange={onDaysChange}
    />
  );
}

// --- Main component ---

export default function TripSettingsModal({
  isOpen,
  onClose,
  organisatieId,
  onSettingsUpdated,
}: TripSettingsModalProps) {
  const {
    settings,
    loading,
    saving,
    error,
    handleSave,
    handleMaxGroepsgrootteChange,
    handleToggleChange,
    handleDaysChange,
  } = useTripSettingsState({ isOpen, organisatieId, onClose, onSettingsUpdated });

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20"
      onClick={onClose}
    >
      <div
        className="mx-4 w-full max-w-2xl rounded-lg bg-white p-8 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <ModalHeader onClose={onClose} saving={saving} />
        <ModalBody
          loading={loading}
          error={error}
          settings={settings}
          saving={saving}
          onMaxGroepsgrootteChange={handleMaxGroepsgrootteChange}
          onToggleChange={handleToggleChange}
          onDaysChange={handleDaysChange}
        />
        <ModalFooter
          onSave={handleSave}
          loading={loading}
          saving={saving}
          hasSettings={!!settings}
        />
      </div>
    </div>
  );
}
