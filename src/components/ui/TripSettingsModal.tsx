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

export default function TripSettingsModal({
  isOpen,
  onClose,
  organisatieId,
  onSettingsUpdated,
}: TripSettingsModalProps) {
  const [settings, setSettings] = useState<TripSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load settings when modal opens
  useEffect(() => {
    if (isOpen && organisatieId) {
      loadSettings();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, organisatieId]);

  const loadSettings = async () => {
    setLoading(true);
    setError(null);

    try {
      const settingsData = await tripSettingsService.getOrCreate(organisatieId);
      setSettings(settingsData);
    } catch (error) {
      console.error('Error loading trip settings:', error);
      setError('Er is een fout opgetreden bij het laden van de instellingen');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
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
    } catch (error) {
      console.error('Error saving trip settings:', error);
      setError('Er is een fout opgetreden bij het opslaan van de instellingen');
    } finally {
      setSaving(false);
    }
  };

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

    setSettings({
      ...settings,
      [field]: !settings[field],
    });
  };

  const handleDaysChange = (field: keyof TripSettings, delta: number) => {
    if (!settings) {
      return;
    }

    const currentValue = settings[field] as number;
    const newValue = Math.max(0, Math.min(365, currentValue + delta));
    setSettings({
      ...settings,
      [field]: newValue,
    });
  };

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.2)' }}
      onClick={onClose}
    >
      <div
        className="mx-4 w-full max-w-2xl rounded-lg bg-white p-8 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-yellow-400">Standaard instellingen voor reizen</h2>
          <button
            onClick={onClose}
            className="text-gray-400 transition-colors hover:text-gray-600"
            disabled={saving}
          >
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Content */}
        {loading && (
          <div className="flex items-center justify-center py-8">
            <div className="text-gray-600">Laden...</div>
          </div>
        )}
        {!loading && error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{error}</p>
          </div>
        )}
        {!loading && !error && settings && (
          <div className="space-y-6">
            {/* Maximale groepsgrootte */}
            <div
              className="flex items-center justify-between pb-4"
              style={{ borderBottom: '1px solid #c2c2c2' }}
            >
              <label className="text-sm font-medium text-gray-700">Maximale groepsgrootte</label>
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => handleMaxGroepsgrootteChange(-1)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-yellow-400 text-gray-800 transition-colors hover:bg-yellow-500"
                  disabled={saving}
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M20 12H4"
                    />
                  </svg>
                </button>
                <span className="min-w-[2rem] text-center text-lg font-semibold text-gray-800">
                  {settings.max_groepsgrootte}
                </span>
                <button
                  onClick={() => handleMaxGroepsgrootteChange(1)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-yellow-400 text-gray-800 transition-colors hover:bg-yellow-500"
                  disabled={saving}
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                    />
                  </svg>
                </button>
              </div>
            </div>

            {/* Pushbericht bij wijziging in reisschema */}
            <div
              className="flex items-center justify-between pb-4"
              style={{ borderBottom: '1px solid #c2c2c2' }}
            >
              <label className="text-sm font-medium text-gray-700">
                Pushbericht bij wijziging in reisschema
              </label>
              <button
                onClick={() => handleToggleChange('pushbericht_reisschema_wijziging')}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  settings.pushbericht_reisschema_wijziging ? 'bg-yellow-400' : 'bg-gray-200'
                }`}
                disabled={saving}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    settings.pushbericht_reisschema_wijziging ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Toon reisschema vanaf */}
            <div
              className="flex items-center justify-between pb-4"
              style={{ borderBottom: '1px solid #c2c2c2' }}
            >
              <label className="text-sm font-medium text-gray-700">
                Toon reisschema vanaf (dagen voor vertrek)
              </label>
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => handleDaysChange('toon_reisschema_dagen_voor_vertrek', -1)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-yellow-400 text-gray-800 transition-colors hover:bg-yellow-500"
                  disabled={saving}
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M20 12H4"
                    />
                  </svg>
                </button>
                <span className="min-w-[2rem] text-center text-lg font-semibold text-gray-800">
                  {settings.toon_reisschema_dagen_voor_vertrek}
                </span>
                <button
                  onClick={() => handleDaysChange('toon_reisschema_dagen_voor_vertrek', 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-yellow-400 text-gray-800 transition-colors hover:bg-yellow-500"
                  disabled={saving}
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                    />
                  </svg>
                </button>
              </div>
            </div>

            {/* Stuur survey aantal dagen na reis */}
            <div
              className="flex items-center justify-between pb-4"
              style={{ borderBottom: '1px solid #c2c2c2' }}
            >
              <label className="text-sm font-medium text-gray-700">
                Stuur survey aantal dagen na reis
              </label>
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => handleDaysChange('stuur_survey_dagen_na_reis', -1)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-yellow-400 text-gray-800 transition-colors hover:bg-yellow-500"
                  disabled={saving}
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M20 12H4"
                    />
                  </svg>
                </button>
                <span className="min-w-[2rem] text-center text-lg font-semibold text-gray-800">
                  {settings.stuur_survey_dagen_na_reis}
                </span>
                <button
                  onClick={() => handleDaysChange('stuur_survey_dagen_na_reis', 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-yellow-400 text-gray-800 transition-colors hover:bg-yellow-500"
                  disabled={saving}
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                    />
                  </svg>
                </button>
              </div>
            </div>

            {/* Auto deactiveer pelgrims aantal dagen na reis */}
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-gray-700">
                Auto deactiveer pelgrims (dagen na reis)
              </label>
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => handleDaysChange('auto_deactiveer_pelgrims_dagen_na_reis', -1)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-yellow-400 text-gray-800 transition-colors hover:bg-yellow-500"
                  disabled={saving}
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M20 12H4"
                    />
                  </svg>
                </button>
                <span className="min-w-[2rem] text-center text-lg font-semibold text-gray-800">
                  {settings.auto_deactiveer_pelgrims_dagen_na_reis ?? 14}
                </span>
                <button
                  onClick={() => handleDaysChange('auto_deactiveer_pelgrims_dagen_na_reis', 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-yellow-400 text-gray-800 transition-colors hover:bg-yellow-500"
                  disabled={saving}
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="mt-8 flex justify-center">
          <button
            onClick={handleSave}
            disabled={loading || saving || !settings}
            className="rounded-lg bg-yellow-400 px-8 py-3 font-medium text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'Opslaan...' : 'Opslaan'}
          </button>
        </div>
      </div>
    </div>
  );
}
