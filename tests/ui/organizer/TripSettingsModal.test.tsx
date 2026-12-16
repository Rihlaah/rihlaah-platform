import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import TripSettingsModal from '@/components/modals/TripSettingsModal';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { TripSettings } from '@/lib/types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const mutateAsync = vi.fn();
let settingsData: TripSettings;

vi.mock('@/hooks/queries/useSettings', () => ({
  useTripSettings: () => ({ data: settingsData, isLoading: false, error: null }),
  useUpdateTripSettings: () => ({ mutateAsync, isPending: false }),
}));

function buildSettings(overrides: Partial<TripSettings> = {}): TripSettings {
  return {
    id: 'settings-1',
    organization_id: 'org-1',
    max_group_size: 15,
    notify_on_schedule_change: true,
    show_schedule_days_before_departure: 7,
    send_survey_days_after_trip: 1,
    auto_deactivate_pilgrims_days_after_trip: 14,
    payment_reminder_days_before_departure: 21,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function renderModal() {
  return render(<TripSettingsModal isOpen onClose={vi.fn()} organizationId="org-1" />, { wrapper });
}

function reminderRow(): HTMLElement {
  return screen.getByText('Betaalherinnering (dagen voor vertrek)').parentElement as HTMLElement;
}

beforeEach(() => {
  mutateAsync.mockReset().mockResolvedValue(undefined);
  settingsData = buildSettings();
});

describe('TripSettingsModal payment reminder stepper (card #608)', () => {
  it('shows the organization default of 21 days', () => {
    renderModal();
    expect(reminderRow()).toHaveTextContent('21');
  });

  it('reads a null value as 21', () => {
    settingsData = buildSettings({ payment_reminder_days_before_departure: null });
    renderModal();
    expect(reminderRow()).toHaveTextContent('21');
  });

  it('saves the stepped value to trip_settings', async () => {
    renderModal();
    await userEvent.click(screen.getByRole('button', { name: 'Betaalherinnering verhogen' }));
    await userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
    expect(mutateAsync).toHaveBeenCalledWith([
      'settings-1',
      expect.objectContaining({ payment_reminder_days_before_departure: 22 }),
    ]);
  });

  it('never steps above 60', async () => {
    settingsData = buildSettings({ payment_reminder_days_before_departure: 60 });
    renderModal();
    await userEvent.click(screen.getByRole('button', { name: 'Betaalherinnering verhogen' }));
    expect(reminderRow()).toHaveTextContent('60');
  });

  it('refuses to save an out-of-range value with a clear message', async () => {
    settingsData = buildSettings({ payment_reminder_days_before_departure: 61 });
    renderModal();
    await userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(
      screen.getByText('Betaalherinnering: kies een geheel aantal dagen tussen 1 en 60.'),
    ).toBeInTheDocument();
  });
});

describe('TripSettingsModal app access row (card #701)', () => {
  it('names the setting as the end of app access and explains it covers guides', () => {
    renderModal();
    expect(screen.getByText('App-toegang stopt (dagen na reis)')).toBeInTheDocument();
    expect(screen.getByText(/Pelgrims en begeleiders van deze reis/)).toBeInTheDocument();
    expect(screen.queryByText('Auto deactiveer pelgrims (dagen na reis)')).not.toBeInTheDocument();
  });
});
