import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { storageKeyFor } from '@/lib/services/hajj/guide-state';
import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import HajjGuide from '@/components/hajj/guide/HajjGuide';
import HajjRegistrationStep from '@/components/hajj/registration/HajjRegistrationStep';
import { HajjCopyProvider } from '@/components/hajj/shell/HajjCopy';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';
import type { HajjStep } from '@/lib/types/hajj';

// "Nog iemand aanmelden" on the default and the Celebrity look: a second registration from one
// device, in guide step 1.

const FIRST = 'HAJJ-2027-00001';
const SECOND = 'HAJJ-2027-00002';
const STORAGE_KEY = storageKeyFor('test-org', '2027');
const DRAFT_ID = '3f2c1a00-0000-4000-8000-000000000002';
const PHOTO_PATH = `drafts/hajj/${DRAFT_ID}/0/pasfoto_1.png`;

const mocks = vi.hoisted(() => ({
  photos: {} as Record<number, Record<string, File>>,
  save: vi.fn(),
  clear: vi.fn(),
  track: vi.fn(),
}));
vi.mock('@/lib/analytics/ga', () => ({ trackGaEvent: vi.fn() }));
vi.mock('@/lib/services/hajj-analytics/hajj-tracker', () => ({
  trackHajjStepView: vi.fn(),
  trackHajjEvent: mocks.track,
}));
vi.mock('@/hooks/hajj-photo/useDevicePhotos', () => ({
  useDevicePhotos: () => ({
    photos: mocks.photos,
    isLoaded: true,
    isPersistent: true,
    save: mocks.save,
  }),
}));
vi.mock('@/lib/hajj-photo/device-photo-store', () => ({ clearDevicePhotos: mocks.clear }));
vi.mock('@/components/hajj/registration/DocumentSlot', () => ({
  default: (props: {
    kind: string;
    deviceFile: File | null;
    onFile: (file: File) => Promise<boolean>;
  }) => (
    <div data-testid={`slot-${props.kind}`}>
      <span>{props.deviceFile?.name ?? 'geen foto'}</span>
      <button type="button" onClick={() => props.onFile(new File(['x'], `tweede-${props.kind}`))}>
        {`Gebruik ${props.kind}`}
      </button>
    </div>
  ),
}));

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
  photoRequirement: 'optional',
  isOpen: true,
  isPreview: false,
  customQuestions: [],
  features: NO_HAJJ_FEATURES,
};

const TEXTS = {
  nl: {
    another: 'Nog iemand aanmelden',
    back: 'Terug naar mijn aanmelding',
    earlier: 'Eerder aangemeld:',
    title: /U bent aangemeld/,
    next: 'Gelukt, volgende stap →',
  },
  en: {
    another: 'Register someone else',
    back: 'Back to my registration',
    earlier: 'Registered earlier:',
    title: /You are registered/,
    next: 'Done, next step →',
  },
  ar: {
    another: 'تسجيل شخص آخر',
    back: 'العودة إلى تسجيلي',
    earlier: 'تم التسجيل سابقا:',
    title: /تم تسجيلك/,
    next: 'تم، الخطوة التالية ←',
  },
} as const;

function stepOf(key: string, number: number): HajjStep {
  return {
    key,
    number,
    phase: 1,
    title: `Titel ${number}`,
    place: 'organization',
    durationLabel: null,
    nusukLabel: null,
    intro: `Uitleg ${number}`,
    how: [],
    needs: [],
    nusukRequirements: [],
    notes: [],
    videoUrl: null,
    cta: null,
    nextLabel: null,
  };
}

const STEPS = [stepOf('aanmelden', 1), stepOf('documenten-klaarzetten', 2)];

function storeRegistration(extra: object = {}) {
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      current: 'aanmelden',
      done: { aanmelden: true },
      checks: { 'aanmelden:0': true },
      registrationNumber: FIRST,
      companionCount: 1,
      returnStepKey: null,
      ...extra,
    }),
  );
}

interface RenderOptions {
  locale?: EnabledLocale;
  informal?: boolean;
  isOpen?: boolean;
  /** The season offers "Voor iemand anders". */
  other?: boolean;
}

async function renderGuide({
  locale = 'nl',
  informal = false,
  isOpen = true,
  other = false,
}: RenderOptions = {}) {
  const config = { ...CONFIG, isOpen, features: { ...NO_HAJJ_FEATURES, other } };
  const slot = <HajjRegistrationStep config={config} notice={<p>Nog niet open</p>} />;
  return render(
    <HajjCopyProvider informal={informal}>
      <HajjGuide
        steps={STEPS}
        phaseLabels={['Voorbereiden']}
        title="Uw Hadj-reis"
        intro="Zo regelt u alles."
        organizationName="Testreizen"
        orgSlug="test-org"
        seasonSlug="2027"
        basePath="/hadj/test-org/2027"
        whatsappNumber={null}
        registrationSlot={slot}
        registrationState={isOpen ? 'open' : 'closed'}
      />
    </HajjCopyProvider>,
    { wrapper: await intlWrapper(locale) },
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const stored = () => JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');

async function fillForm() {
  const user = userEvent.setup({ delay: null });
  await user.type(await screen.findByLabelText('Voornaam'), 'Maryam');
  await user.type(screen.getByLabelText('Achternaam'), 'Bakker');
  await user.click(screen.getByRole('radio', { name: 'Vrouw' }));
  await user.type(screen.getByLabelText('E-mailadres'), 'aisha@example.test');
  await user.type(screen.getByLabelText('Telefoonnummer'), '0612345678');
  await user.type(screen.getByLabelText('Paspoortnummer'), 'NX0011235');
  await user.click(document.getElementById('hajj-consent') as HTMLElement);
}

function stubApi(registrationNumber = SECOND) {
  const answer = (status: number, body: object) => ({ ok: true, status, json: async () => body });
  const fetchMock = vi.fn(async (url: string) => {
    if (url.endsWith('/registrations')) {
      return answer(201, { registration_number: registrationNumber });
    }
    if (url.endsWith('/drafts')) {
      return answer(201, {
        draft_id: DRAFT_ID,
        draft_token: 'ab'.repeat(24),
        expires_at: '2099-01-01T00:00:00Z',
      });
    }
    return answer(201, { path: PHOTO_PATH });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  mocks.photos = {};
  mocks.save.mockClear();
  mocks.clear.mockClear();
  mocks.track.mockClear();
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});

describe('register somebody else', () => {
  it.each(['nl', 'en', 'ar'] as const)(
    '%s: opens an empty form and goes back to the confirmation',
    async (locale) => {
      const texts = TEXTS[locale];
      storeRegistration();
      await renderGuide({ locale });
      const before = stored();
      await userEvent.click(button(texts.another));

      expect(screen.getByRole('heading', { name: texts.another })).toHaveFocus();
      for (const field of await screen.findAllByRole('textbox')) {
        expect(field).toHaveValue('');
      }
      expect(screen.queryByText(FIRST)).not.toBeInTheDocument();
      // The way on is sending the form, as for a first registration.
      expect(screen.queryByRole('button', { name: texts.next })).not.toBeInTheDocument();

      await userEvent.click(button(texts.back));
      expect(screen.getByRole('heading', { name: texts.title })).toHaveFocus();
      expect(screen.getByText(FIRST)).toBeInTheDocument();
      expect(stored()).toEqual(before);
    },
  );

  it('speaks with "je" on the Celebrity look', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    storeRegistration();
    await renderGuide({ informal: true });
    await userEvent.click(button('Nog iemand aanmelden'));
    await userEvent.click(await screen.findByRole('button', { name: 'Gegevens wissen' }));
    expect(confirm).toHaveBeenCalledWith(
      'Wil je alle ingevulde gegevens van deze aanmelding wissen?',
    );
    await userEvent.click(button('Terug naar mijn aanmelding'));
    expect(screen.getByRole('heading', { name: /Je bent aangemeld/ })).toBeInTheDocument();
  });

  it('is not offered when the registration is closed, nor before registering', async () => {
    storeRegistration();
    const { unmount } = await renderGuide({ isOpen: false });
    expect(screen.getByText(FIRST)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nog iemand aanmelden' })).toBeNull();
    unmount();

    window.localStorage.clear();
    await renderGuide();
    expect(screen.queryByRole('button', { name: 'Nog iemand aanmelden' })).toBeNull();
  });

  it('shows the new number with the earlier one below it', async () => {
    const fetchMock = stubApi();
    storeRegistration();
    await renderGuide();
    await userEvent.click(button('Nog iemand aanmelden'));
    await fillForm();
    await userEvent.click(button('Gebruik pasfoto'));
    await waitFor(() =>
      expect(screen.getByTestId('slot-pasfoto')).toHaveTextContent('tweede-pasfoto'),
    );
    await userEvent.click(button('Aanmelding versturen'));

    expect(await screen.findByText(SECOND)).toBeInTheDocument();
    expect(screen.getByText(/Eerder aangemeld:/)).toHaveTextContent(`Eerder aangemeld: ${FIRST}`);
    expect(screen.getByRole('heading', { name: /U bent aangemeld/ })).toHaveFocus();
    expect(stored()).toMatchObject({
      current: 'aanmelden',
      registrationNumber: SECOND,
      earlierRegistrationNumbers: [FIRST],
      companionCount: 1,
      checks: { 'aanmelden:0': true },
    });
    const sent = fetchMock.mock.calls.find(([url]) => url.endsWith('/registrations')) as unknown[];
    expect(JSON.parse((sent[1] as RequestInit).body as string)).toMatchObject({
      first_name: 'Maryam',
      photo_path: PHOTO_PATH,
      draft_id: DRAFT_ID,
    });
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.track.mock.calls.map(([type]) => type)).toContain('registration_sent');
  });

  it('never shows or clears the photos of the first person', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mocks.photos = { 0: { pasfoto: new File(['x'], 'eerste-pasfoto') } };
    storeRegistration();
    await renderGuide();
    await userEvent.click(button('Nog iemand aanmelden'));
    expect(await screen.findByTestId('slot-pasfoto')).toHaveTextContent('geen foto');
    await userEvent.click(button('Gegevens wissen'));
    expect(mocks.clear).not.toHaveBeenCalled();
  });

  it('a third registration starts empty again', async () => {
    stubApi('HAJJ-2027-00003');
    storeRegistration({ registrationNumber: SECOND, earlierRegistrationNumbers: [FIRST] });
    await renderGuide();
    await userEvent.click(button('Nog iemand aanmelden'));
    await fillForm();
    await userEvent.click(button('Aanmelding versturen'));
    await screen.findByText('HAJJ-2027-00003');
    expect(screen.getByText(/Eerder aangemeld:/)).toHaveTextContent(`${FIRST}, ${SECOND}`);
    await userEvent.click(button('Nog iemand aanmelden'));
    expect(await screen.findByLabelText('Voornaam')).toHaveValue('');
  });
});

describe('who the registration is for', () => {
  const MYSELF = 'Voor mijzelf';
  const SOMEONE_ELSE = 'Voor iemand anders';
  const CHOOSE = 'Kies voor wie u deze aanmelding doet.';
  const radio = (name: string) => screen.getByRole('radio', { name });
  const send = () => userEvent.click(button('Aanmelding versturen'));
  const registrationsOf = (fetchMock: ReturnType<typeof stubApi>) =>
    fetchMock.mock.calls
      .filter(([url]) => url.endsWith('/registrations'))
      .map((call) => JSON.parse((call as unknown as [string, { body: string }])[1].body));

  async function openAnother(options: RenderOptions = {}) {
    storeRegistration();
    const view = await renderGuide({ other: true, ...options });
    await userEvent.click(button('Nog iemand aanmelden'));
    await screen.findByLabelText('Voornaam');
    return view;
  }

  it('is the visitor on the first registration', async () => {
    await renderGuide({ other: true });

    expect(await screen.findByRole('radio', { name: MYSELF })).toBeChecked();
  });

  it('is not chosen for a further person, who cannot be sent without the choice', async () => {
    const fetchMock = stubApi();
    await openAnother();
    expect(radio(MYSELF)).not.toBeChecked();
    expect(radio(SOMEONE_ELSE)).not.toBeChecked();

    await fillForm();
    await send();

    expect(await screen.findByRole('link', { name: CHOOSE })).toBeInTheDocument();
    expect(
      screen.getByRole('group', { name: 'Voor wie meldt u aan?' }),
    ).toHaveAccessibleDescription(CHOOSE);
    expect(registrationsOf(fetchMock)).toEqual([]);

    await userEvent.click(radio(MYSELF));
    expect(screen.queryByText(CHOOSE)).not.toBeInTheDocument();
    await send();

    expect(await screen.findByText(SECOND)).toBeInTheDocument();
    expect(registrationsOf(fetchMock)).toMatchObject([{ registered_for: 'self' }]);
  });

  it('asks it with "je" on the Celebrity look', async () => {
    stubApi();
    await openAnother({ informal: true });
    await fillForm();
    await send();

    expect(
      await screen.findByRole('link', { name: 'Kies voor wie je deze aanmelding doet.' }),
    ).toBeInTheDocument();
  });

  it('is not chosen again after clearing the data', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await openAnother();
    await userEvent.click(radio(SOMEONE_ELSE));

    await userEvent.click(button('Gegevens wissen'));

    expect(radio(MYSELF)).not.toBeChecked();
    expect(radio(SOMEONE_ELSE)).not.toBeChecked();
  });

  it('keeps the choice of a half-typed form after a reload', async () => {
    const { unmount } = await openAnother();
    await userEvent.click(radio(SOMEONE_ELSE));
    unmount();

    await renderGuide({ other: true });
    await userEvent.click(button('Nog iemand aanmelden'));

    expect(await screen.findByRole('radio', { name: SOMEONE_ELSE })).toBeChecked();
  });
});
