import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import HajjRegistrationForm from '@/components/hajj/registration/HajjRegistrationForm';
import RegistrationConfirmation from '@/components/hajj/registration/RegistrationConfirmation';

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

async function renderForm(locale: EnabledLocale, onRegistered = vi.fn()) {
  const view = render(
    <>
      <HajjRegistrationForm config={CONFIG} onRegistered={onRegistered} />
    </>,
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
    ['nl', 'Controleer de volgende vragen:', 'Vul je voornaam in zoals in je paspoort.'],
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
});

describe('the field messages', () => {
  async function sendEmpty() {
    await renderForm('nl');
    await userEvent.click(screen.getByRole('button', { name: LABELS.nl.submit }));
    return within(await screen.findByRole('alert'));
  }

  it('says "je" in every check before sending', async () => {
    const alert = await sendEmpty();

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

  async function fillAndSend(fetchMock: ReturnType<typeof vi.fn>) {
    vi.stubGlobal('fetch', fetchMock);
    await renderForm('nl');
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

  const sendFilled = (status: number, body: object) =>
    fillAndSend(vi.fn().mockResolvedValue({ ok: false, status, json: async () => body }));

  const REFUSED_FIELDS = {
    code: 'INVALID',
    error: 'Niet alle gegevens zijn goed ingevuld. Controleer het formulier.',
    fields: {
      passport_number: 'Vul je paspoortnummer in (letters en cijfers).',
      companion_count: 'Je kunt met maximaal 2 medereizigers aanmelden.',
    },
  };

  it('says "je" in the field messages the API answers', async () => {
    await sendFilled(422, REFUSED_FIELDS);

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
      'Je hebt je al geregistreerd. Wil je je registratie wijzigen? Neem dan contact met ons op.',
    ],
    [
      422,
      'DRAFT_EXPIRED',
      'Je foto’s zijn niet meer bij ons bekend. Voeg de foto’s opnieuw toe en probeer het nog eens.',
    ],
  ])('shows the API answer %i %s', async (status, code, sent) => {
    await sendFilled(status, { code, error: sent });

    expect(await screen.findByText(sent)).toBeInTheDocument();
  });

  it('marks the field of a passport number that is used already', async () => {
    const used = 'Dit paspoortnummer is al gebruikt voor dit seizoen. Controleer het nummer.';
    await sendFilled(409, {
      code: 'DUPLICATE',
      error: 'Het paspoortnummer NX1 van Aisha Jansen is al gebruikt.',
      fields: { passport_number: used },
    });

    expect(await screen.findByRole('link', { name: used })).toBeInTheDocument();
    expect(
      screen.getByText('Het paspoortnummer NX1 van Aisha Jansen is al gebruikt.'),
    ).toBeInTheDocument();
  });

  it('says "je" when there is no connection', async () => {
    await fillAndSend(vi.fn().mockRejectedValue(new Error('offline')));

    expect(
      await screen.findByText(
        'Er is geen verbinding. Controleer je internet en probeer het opnieuw.',
      ),
    ).toBeInTheDocument();
  });
});

describe('registration confirmation', () => {
  it.each([
    ['nl', 'Je bent aangemeld'],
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
    await renderForm(locale, onRegistered);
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
      expect(JSON.parse(String((init as RequestInit).body))).toEqual({
        ...EXPECTED_BODY,
        potential_token: expect.stringMatching(/^[0-9a-f]{48}$/),
      });
      expect([onRegistered.mock.calls, mocks.trackGaEvent.mock.calls]).toEqual(EXPECTED_HAND_OVER);
    },
  );

  it.each([
    ['nl', 'Er is geen verbinding. Controleer je internet en probeer het opnieuw.'],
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
