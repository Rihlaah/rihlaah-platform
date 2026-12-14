import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { Settings } from '@/app/booking/complete-profile/ProfileFormFields';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';

import UpdatePassportForm from '@/app/pelgrim/update-passport/UpdatePassportForm';

// Card #703: the passport-update form in the language of the visitor. The
// Dutch sentences are fixed in UpdatePassportForm.test.tsx.

const SETTINGS: Settings = {
  primaryColor: '#b38944',
  buttonColor: '#b38944',
  backgroundColor: '#f3efe9',
  headerBackgroundColor: '#f3efe9',
  logoUrl: null,
  secondaryColor: '#ffffff',
};

const TOKEN = 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a59687';
const LOCALES: EnabledLocale[] = ['en', 'ar'];

const fetchMock = vi.fn();

async function renderForm(locale: EnabledLocale) {
  const wrapper = await intlWrapper(locale);
  return render(
    <UpdatePassportForm token={TOKEN} pilgrimName="Amina Booker" settings={SETTINGS} />,
    { wrapper },
  );
}

async function fillAndSubmit(container: HTMLElement, submitLabel: string) {
  const user = userEvent.setup();
  await user.type(container.querySelector('input[type="text"]') as HTMLInputElement, 'NL1234567');
  fireEvent.change(container.querySelector('input[type="date"]') as HTMLInputElement, {
    target: { value: '2032-01-31' },
  });
  await user.upload(
    container.querySelector('#passport-upload-update') as HTMLInputElement,
    new File(['bytes'], 'paspoort.pdf', { type: 'application/pdf' }),
  );
  await user.click(screen.getByRole('button', { name: submitLabel }));
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each(LOCALES)('UpdatePassportForm in %s', (locale) => {
  it('shows the heading, the introduction and the three passport fields', async () => {
    const translate = await translatorFor(locale);
    await renderForm(locale);

    expect(
      screen.getByRole('heading', { name: translate('public.passportUpdate.title') }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Amina Booker/)).toBeInTheDocument();
    expect(screen.getByText(translate('pilgrims.new.fields.passportNumber'))).toBeInTheDocument();
    expect(
      screen.getByText(translate('public.completeProfile.passport.expiry')),
    ).toBeInTheDocument();
    expect(screen.getByText(translate('public.completeProfile.passport.copy'))).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: translate('public.passportUpdate.submit') }),
    ).toBeInTheDocument();
  });

  it('keeps the passport number and the dates left to right', async () => {
    const { container } = await renderForm(locale);

    expect(container.querySelector('input[type="text"]')).toHaveAttribute('dir', 'ltr');
    expect(container.querySelector('input[type="date"]')).toHaveAttribute('dir', 'ltr');
  });

  it('refuses an empty form in the language of the page', async () => {
    const translate = await translatorFor(locale);
    await renderForm(locale);

    await userEvent.click(
      screen.getByRole('button', { name: translate('public.passportUpdate.submit') }),
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText(translate('public.passportUpdate.missingFields'))).toBeInTheDocument();
  });

  it('sends the language of the page along and shows the thank-you message', async () => {
    const translate = await translatorFor(locale);
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });

    const { container } = await renderForm(locale);
    await fillAndSubmit(container, translate('public.passportUpdate.submit'));

    await waitFor(() => {
      expect(screen.getByText(translate('public.passportUpdate.success'))).toBeInTheDocument();
    });
    const [, init] = fetchMock.mock.calls[0] as [string, { headers: Record<string, string> }];
    expect(init.headers['x-app-locale']).toBe(locale);
  });

  it('lists the failing trips with a date in Western digits', async () => {
    const translate = await translatorFor(locale);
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
            required_until: '2026-09-20',
          },
        ],
        newLinkSent: true,
      }),
    });

    const { container } = await renderForm(locale);
    await fillAndSubmit(container, translate('public.passportUpdate.submit'));

    await waitFor(() => {
      expect(
        screen.getByText(translate('public.passportUpdate.insufficient.heading')),
      ).toBeInTheDocument();
    });
    const item = screen.getByText(/Umrah maart/);
    expect(item.textContent).toMatch(/2026/);
    expect(item.textContent).not.toMatch(/[٠-٩]/);
    expect(
      screen.getByText(translate('public.passportUpdate.insufficient.newLinkSent')),
    ).toBeInTheDocument();
    expect(container.querySelector('fieldset')).toBeDisabled();
  });

  it('shows the sentence of the code the server answered', async () => {
    const translate = await translatorFor(locale);
    fetchMock.mockResolvedValue({
      ok: false,
      status: 410,
      json: async () => ({ error: 'TOKEN_EXPIRED' }),
    });

    const { container } = await renderForm(locale);
    await fillAndSubmit(container, translate('public.passportUpdate.submit'));

    await waitFor(() => {
      expect(
        screen.getByText(translate('public.passportUpdate.expired.message')),
      ).toBeInTheDocument();
    });
  });
});
