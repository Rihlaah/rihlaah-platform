import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjRegistrationForm from '@/components/hajj/registration/HajjRegistrationForm';
import RegistrationConfirmation from '@/components/hajj/registration/RegistrationConfirmation';
import { HajjCopyProvider } from '@/components/hajj/shell/HajjCopy';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';

vi.mock('@/hooks/hajj-photo/useDevicePhotos', () => ({
  useDevicePhotos: () => ({ photos: {}, isLoaded: true, isPersistent: true, save: vi.fn() }),
}));

// Card #703: the registration form of guide step 1 in English and Arabic, and the Celebrity Hajj
// voice that stays Dutch.

const CONFIG: HajjRegistrationFormConfig = {
  orgSlug: 'test-org',
  seasonSlug: '2027',
  organizationName: 'Testreizen',
  organizationEmail: 'info@example.test',
  organizationPhone: null,
  whatsappNumber: null,
  maxPersons: 4,
  privacyUrl: 'https://example.test/privacy',
  passportCopyRequirement: 'hidden',
  photoRequirement: 'hidden',
  isOpen: true,
  isPreview: false,
};

const LABELS: Record<EnabledLocale, Record<string, string>> = {
  nl: {
    first: 'Voornaam',
    gender: 'Geslacht',
    male: 'Man',
    email: 'E-mailadres',
    submit: 'Aanmelding versturen',
    clear: 'Gegevens wissen',
  },
  en: {
    first: 'First name',
    gender: 'Gender',
    male: 'Male',
    email: 'E-mail address',
    submit: 'Send registration',
    clear: 'Clear data',
  },
  ar: {
    first: 'الاسم الأول',
    gender: 'الجنس',
    male: 'ذكر',
    email: 'البريد الإلكتروني',
    submit: 'إرسال التسجيل',
    clear: 'مسح البيانات',
  },
};

async function renderForm(locale: EnabledLocale, informal = false) {
  const view = render(
    <HajjCopyProvider informal={informal}>
      <HajjRegistrationForm config={CONFIG} onRegistered={vi.fn()} />
    </HajjCopyProvider>,
    { wrapper: await intlWrapper(locale) },
  );
  await screen.findByRole('button', { name: LABELS[locale]?.submit ?? '' });
  return view;
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('registration form', () => {
  it.each(['nl', 'en', 'ar'] as const)(
    '%s: writes the labels, the options and the buttons',
    async (locale) => {
      await renderForm(locale);
      const labels = LABELS[locale] ?? {};

      expect(screen.getByLabelText(labels.first ?? '')).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: labels.male ?? '' })).toBeInTheDocument();
      expect(screen.getByLabelText(labels.email ?? '')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: labels.clear ?? '' })).toBeInTheDocument();
    },
  );

  it.each(['en', 'ar'] as const)(
    '%s: keeps e-mail, phone and passport number left to right and names open',
    async (locale) => {
      await renderForm(locale);
      const labels = LABELS[locale] ?? {};

      expect(screen.getByLabelText(labels.email ?? '')).toHaveAttribute('dir', 'ltr');
      expect(screen.getByLabelText(labels.first ?? '')).toHaveAttribute('dir', 'auto');
      for (const input of screen.getAllByRole('textbox')) {
        expect(['ltr', 'auto']).toContain(input.getAttribute('dir'));
      }
    },
  );

  it.each([
    ['nl', 'Controleer de volgende vragen:', 'Vul uw voornaam in zoals in uw paspoort.'],
    [
      'en',
      'Check the following questions:',
      'Enter your first name as it appears in your passport.',
    ],
    ['ar', 'يرجى مراجعة الأسئلة التالية:', 'أدخل اسمك الأول كما هو مكتوب في جواز سفرك.'],
  ] as const)(
    '%s: shows the summary and the field errors in the same language',
    async (locale, summary, firstNameError) => {
      await renderForm(locale);
      await userEvent.click(screen.getByRole('button', { name: LABELS[locale]?.submit ?? '' }));

      const alert = await screen.findByRole('alert');
      expect(within(alert).getByText(summary)).toBeInTheDocument();
      expect(within(alert).getByRole('link', { name: firstNameError })).toBeInTheDocument();
    },
  );

  it('shows the consent with a privacy link in the language of the visitor', async () => {
    await renderForm('en');

    const link = screen.getByRole('link', { name: 'privacy policy' });
    expect(link).toHaveAttribute('href', 'https://example.test/privacy');
    expect(screen.getByText(/I give Testreizen permission/)).toBeInTheDocument();
  });

  it('keeps the Celebrity Hajj voice in Dutch and English-speaking visitors in English', async () => {
    const { unmount } = await renderForm('nl', true);
    expect(screen.getByPlaceholderText('Je voornaam')).toBeInTheDocument();
    unmount();

    await renderForm('en', true);
    expect(screen.getByPlaceholderText('Enter your first name')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Je voornaam')).not.toBeInTheDocument();
  });
});

describe('registration confirmation', () => {
  it.each([
    ['nl', 'U bent aangemeld'],
    ['en', 'You are registered'],
    ['ar', 'تم تسجيلك'],
  ] as const)(
    '%s: confirms the registration and keeps the number intact',
    async (locale, title) => {
      render(
        <RegistrationConfirmation
          registrationNumber="HAJJ-2027-0042"
          organizationName="Testreizen"
        />,
        {
          wrapper: await intlWrapper(locale),
        },
      );

      expect(screen.getByRole('heading', { name: new RegExp(title) })).toBeInTheDocument();
      expect(screen.getByText('HAJJ-2027-0042').tagName).toBe('BDI');
    },
  );
});
