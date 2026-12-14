import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { formatDutchDate } from '@/lib/utils/passport-validity';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { Settings } from '@/app/booking/complete-profile/ProfileFormFields';

import UpdatePassportForm from '@/app/pelgrim/update-passport/UpdatePassportForm';

/**
 * Card #250: the tokenized self-service passport form. It reuses the
 * complete-profile `PassportSection`, so this suite covers the states the
 * standalone page adds — success and the insufficient-passport lock.
 */

const SETTINGS: Settings = {
  primaryColor: '#b38944',
  buttonColor: '#b38944',
  backgroundColor: '#f3efe9',
  headerBackgroundColor: '#f3efe9',
  logoUrl: null,
  secondaryColor: '#ffffff',
};

const TOKEN = 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a59687';
const REQUIRED_UNTIL = '2026-09-20';

const fetchMock = vi.fn();
let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

function renderForm() {
  return render(
    <UpdatePassportForm token={TOKEN} pilgrimName="Amina Booker" settings={SETTINGS} />,
    { wrapper },
  );
}

async function fillAndSubmit(container: HTMLElement) {
  const user = userEvent.setup();
  const numberInput = container.querySelector('input[type="text"]') as HTMLInputElement;
  await user.type(numberInput, 'NL1234567');

  const dateInput = container.querySelector('input[type="date"]') as HTMLInputElement;
  fireEvent.change(dateInput, { target: { value: '2032-01-31' } });

  const fileInput = container.querySelector('#passport-upload-update') as HTMLInputElement;
  await user.upload(fileInput, new File(['bytes'], 'paspoort.pdf', { type: 'application/pdf' }));

  await user.click(screen.getByRole('button', { name: 'Gegevens opslaan' }));
}

beforeEach(async () => {
  wrapper = await intlWrapper('nl');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('UpdatePassportForm rendering', () => {
  it('shows the pilgrim name and the three passport fields', () => {
    renderForm();

    expect(screen.getByRole('heading', { name: 'Paspoortgegevens bijwerken' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Voor Amina Booker. Vul de gegevens van het nieuwe paspoort in en upload een kopie.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Paspoortnummer *')).toBeInTheDocument();
    expect(screen.getByText('Vervaldatum *')).toBeInTheDocument();
    expect(screen.getByText('Kopie paspoort *')).toBeInTheDocument();
  });

  it('refuses to submit while a field is empty', async () => {
    renderForm();

    await userEvent.click(screen.getByRole('button', { name: 'Gegevens opslaan' }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        'Vul het paspoortnummer en de vervaldatum in en upload een kopie van uw paspoort.',
      ),
    ).toBeInTheDocument();
  });
});

describe('UpdatePassportForm success', () => {
  it('posts the form data and replaces the form with the thank-you message', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });

    const { container } = renderForm();
    await fillAndSubmit(container);

    await waitFor(() => {
      expect(screen.getByText('Bedankt! Uw paspoortgegevens zijn bijgewerkt.')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Gegevens opslaan' })).not.toBeInTheDocument();

    const [url, init] = fetchMock.mock.calls[0] as [string, { method: string; body: FormData }];
    expect(url).toBe('/api/public/passport-update');
    expect(init.method).toBe('POST');
    expect(init.body.get('token')).toBe(TOKEN);
    expect(init.body.get('passport_number')).toBe('NL1234567');
    expect(init.body.get('passport_expiry_date')).toBe('2032-01-31');
    expect(init.body.get('file')).toBeInstanceOf(File);
  });
});

describe('UpdatePassportForm insufficient passport', () => {
  it('lists every failing trip and locks the form once a new link was sent', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        error: 'PASSPORT_STILL_INSUFFICIENT',
        failingTrips: [
          {
            trip_id: 'trip-1',
            trip_name: 'Umrah maart',
            end_date: '2026-03-20',
            required_until: REQUIRED_UNTIL,
          },
          {
            trip_id: 'trip-2',
            trip_name: 'Hajj 2026',
            end_date: '2026-06-10',
            required_until: '2026-12-10',
          },
        ],
        newLinkSent: true,
      }),
    });

    const { container } = renderForm();
    await fillAndSubmit(container);

    await waitFor(() => {
      expect(screen.getByText('Dit paspoort is nog niet lang genoeg geldig:')).toBeInTheDocument();
    });
    expect(
      screen.getByText(`Umrah maart: geldig tot minimaal ${formatDutchDate(REQUIRED_UNTIL)}`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`Hajj 2026: geldig tot minimaal ${formatDutchDate('2026-12-10')}`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'We hebben u een e-mail met een nieuwe link gestuurd om het opnieuw te proberen.',
      ),
    ).toBeInTheDocument();

    expect(container.querySelector('fieldset')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Gegevens opslaan' })).toBeDisabled();
  });

  it('locks the form on a still-insufficient passport even when no new link was sent', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        error: 'PASSPORT_STILL_INSUFFICIENT',
        failingTrips: [],
        newLinkSent: false,
      }),
    });

    const { container } = renderForm();
    await fillAndSubmit(container);

    await waitFor(() => {
      expect(
        screen.getByText(
          'Deze link kan niet opnieuw worden gebruikt. Neem contact op met uw reisorganisatie voor een nieuwe link.',
        ),
      ).toBeInTheDocument();
    });
    expect(container.querySelector('fieldset')).toBeDisabled();
  });

  it('shows the matching sentence for a revoked token', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 410,
      json: async () => ({ error: 'TOKEN_REVOKED' }),
    });

    const { container } = renderForm();
    await fillAndSubmit(container);

    await waitFor(() => {
      expect(
        screen.getByText(
          'Deze link is vervangen door een nieuwere link. Gebruik de link uit de meest recente e-mail.',
        ),
      ).toBeInTheDocument();
    });
    expect(container.querySelector('fieldset')).not.toBeDisabled();
  });

  it('falls back to the generic message for an unexpected code', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ error: 'Internal server error' }),
    });

    const { container } = renderForm();
    await fillAndSubmit(container);

    await waitFor(() => {
      expect(
        screen.getByText('Er is iets misgegaan. Probeer het later opnieuw.'),
      ).toBeInTheDocument();
    });
  });
});
