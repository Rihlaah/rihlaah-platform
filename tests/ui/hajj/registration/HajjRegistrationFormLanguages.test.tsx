import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import HajjRegistrationForm from '@/components/hajj/registration/HajjRegistrationForm';
import RegistrationConfirmation from '@/components/hajj/registration/RegistrationConfirmation';
import { HajjCopyProvider } from '@/components/hajj/shell/HajjCopy';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';

const mocks = vi.hoisted(() => ({ trackGaEvent: vi.fn() }));

vi.mock('@/lib/analytics/ga', () => ({ trackGaEvent: mocks.trackGaEvent }));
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
  customQuestions: [],
  features: NO_HAJJ_FEATURES,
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

async function renderForm(locale: EnabledLocale, informal = false, onRegistered = vi.fn()) {
  const view = render(
    <HajjCopyProvider informal={informal}>
      <HajjRegistrationForm config={CONFIG} onRegistered={onRegistered} />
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

describe('the field messages in the Celebrity Hajj voice', () => {
  async function sendEmpty(informal: boolean) {
    await renderForm('nl', informal);
    await userEvent.click(screen.getByRole('button', { name: LABELS.nl.submit }));
    return within(await screen.findByRole('alert'));
  }

  it('says "je" in every check before sending', async () => {
    const alert = await sendEmpty(true);

    for (const message of [
      'Vul je voornaam in zoals in je paspoort.',
      'Vul je achternaam in zoals in je paspoort.',
      'Vul je e-mailadres in.',
      'Vul je telefoonnummer in.',
      'Vul je paspoortnummer in (letters en cijfers).',
      'Geef toestemming om je aanmelding te versturen.',
    ]) {
      expect(alert.getByRole('link', { name: message })).toBeInTheDocument();
    }
  });

  // The API writes its sentences with "u" for every client; the Celebrity page rewords them.
  async function fillAndSend(informal: boolean, fetchMock: ReturnType<typeof vi.fn>) {
    vi.stubGlobal('fetch', fetchMock);
    await renderForm('nl', informal);
    const user = userEvent.setup({ delay: null });
    await user.type(screen.getByLabelText(LABELS.nl.first), 'Aisha');
    await user.type(document.getElementById('hajj-last_name') as HTMLElement, 'Bakker');
    await user.click(screen.getByRole('radio', { name: LABELS.nl.male }));
    await user.type(screen.getByLabelText(LABELS.nl.email), 'aisha@example.test');
    await user.type(document.getElementById('hajj-phone') as HTMLElement, '0612345678');
    await user.type(document.getElementById('hajj-passport_number') as HTMLElement, 'NX0011234');
    await user.click(document.getElementById('hajj-consent') as HTMLElement);
    await user.click(screen.getByRole('button', { name: LABELS.nl.submit }));
  }

  const sendFilled = (informal: boolean, status: number, body: object) =>
    fillAndSend(informal, vi.fn().mockResolvedValue({ ok: false, status, json: async () => body }));

  const REFUSED_FIELDS = {
    code: 'INVALID',
    error: 'Niet alle gegevens zijn goed ingevuld. Controleer het formulier.',
    fields: {
      passport_number: 'Vul uw paspoortnummer in (letters en cijfers).',
      companion_count: 'U kunt met maximaal 2 medereizigers aanmelden.',
    },
  };

  it('says "je" in the field messages the API answers', async () => {
    await sendFilled(true, 422, REFUSED_FIELDS);

    expect(
      await screen.findByRole('link', { name: 'Vul je paspoortnummer in (letters en cijfers).' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Je kunt met maximaal 2 medereizigers aanmelden.' }),
    ).toBeInTheDocument();
  });

  it.each([
    [
      409,
      'DUPLICATE',
      'U heeft zich al geregistreerd. Wilt u uw registratie wijzigen? Neem dan contact met ons op.',
      'Je hebt je al geregistreerd. Wil je je registratie wijzigen? Neem dan contact met ons op.',
    ],
    [
      422,
      'DRAFT_EXPIRED',
      'Uw foto’s zijn niet meer bij ons bekend. Voeg de foto’s opnieuw toe en probeer het nog eens.',
      'Je foto’s zijn niet meer bij ons bekend. Voeg de foto’s opnieuw toe en probeer het nog eens.',
    ],
  ])('says "je" in the API answer %i %s', async (status, code, sent, shown) => {
    await sendFilled(true, status, { code, error: sent });

    expect(await screen.findByText(shown)).toBeInTheDocument();
    expect(screen.queryByText(sent)).not.toBeInTheDocument();
  });

  it('shows the API answer unchanged in every other look', async () => {
    await sendFilled(false, 422, REFUSED_FIELDS);

    expect(
      await screen.findByRole('link', { name: 'Vul uw paspoortnummer in (letters en cijfers).' }),
    ).toBeInTheDocument();
  });

  it('says "je" when there is no connection', async () => {
    await fillAndSend(true, vi.fn().mockRejectedValue(new Error('offline')));

    expect(
      await screen.findByText(
        'Er is geen verbinding. Controleer je internet en probeer het opnieuw.',
      ),
    ).toBeInTheDocument();
  });

  it('keeps "u" in every other look', async () => {
    const alert = await sendEmpty(false);

    expect(
      alert.getByRole('link', { name: 'Geef toestemming om uw aanmelding te versturen.' }),
    ).toBeInTheDocument();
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

// The send and what is tracked do not depend on the language: the request body, the analytics
// event and the hand-over to the guide are the same in Dutch, English and Arabic.
describe('sending the registration', () => {
  async function fillAndSend(locale: EnabledLocale, onRegistered = vi.fn()) {
    await renderForm(locale, false, onRegistered);
    const labels = LABELS[locale] ?? {};
    // No pause between two keystrokes: typing 40 characters would take seconds on a slow runner.
    const user = userEvent.setup({ delay: null });
    await user.type(screen.getByLabelText(labels.first ?? ''), 'Aisha');
    await user.type(document.getElementById('hajj-last_name') as HTMLElement, 'Bakker');
    await user.click(screen.getByRole('radio', { name: labels.male ?? '' }));
    await user.type(screen.getByLabelText(labels.email ?? ''), 'aisha@example.test');
    await user.type(document.getElementById('hajj-phone') as HTMLElement, '0612345678');
    await user.type(document.getElementById('hajj-passport_number') as HTMLElement, 'NX0011234');
    await user.click(document.getElementById('hajj-consent') as HTMLElement);
    await user.click(screen.getByRole('button', { name: labels.submit ?? '' }));
  }

  // The same literal for every language: Dutch, English and Arabic send one body, track the same
  // events and hand the same registration over. One test per language, so a slow machine only
  // slows the language it is running.
  const EXPECTED_BODY = {
    first_name: 'Aisha',
    last_name: 'Bakker',
    gender: 'male',
    email: 'aisha@example.test',
    phone: '0612345678',
    passport_number: 'NX0011234',
    companion_count: 0,
    passport_path: null,
    photo_path: null,
    consent: true,
    draft_id: null,
    draft_token: null,
    website: '',
  };
  const EXPECTED_HAND_OVER = [
    [[{ registrationNumber: 'HAJJ-2027-0042', companionCount: 0 }]],
    [
      ['hajj_registration_start', { season: '2027' }],
      ['hajj_registration_submit', { season: '2027', companions: 0 }],
    ],
  ];

  it.each(['nl', 'en', 'ar'] as const)(
    '%s: posts the same body, event and hand-over',
    async (locale) => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 201,
        json: async () => ({ registration_number: 'HAJJ-2027-0042' }),
      });
      vi.stubGlobal('fetch', fetchMock);
      const onRegistered = vi.fn();
      mocks.trackGaEvent.mockClear();
      window.localStorage.clear();
      await fillAndSend(locale, onRegistered);
      await vi.waitFor(() => expect(onRegistered).toHaveBeenCalled());

      const [, init] =
        fetchMock.mock.calls.find(([url]) => String(url).endsWith('/registrations')) ?? [];
      expect(JSON.parse(String((init as RequestInit).body))).toEqual(EXPECTED_BODY);
      expect([onRegistered.mock.calls, mocks.trackGaEvent.mock.calls]).toEqual(EXPECTED_HAND_OVER);
    },
  );

  it.each([
    ['nl', 'Er is geen verbinding. Controleer uw internet en probeer het opnieuw.'],
    ['en', 'There is no connection. Check your internet and try again.'],
    ['ar', 'لا يوجد اتصال. يرجى التحقق من الإنترنت والمحاولة مرة أخرى.'],
  ] as const)(
    '%s: writes the page sentence when there is no connection',
    async (locale, sentence) => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
      await fillAndSend(locale);

      expect(await screen.findByText(sentence)).toBeInTheDocument();
    },
  );
});
