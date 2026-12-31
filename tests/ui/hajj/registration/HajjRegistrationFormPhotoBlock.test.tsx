import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createEmptyForm,
  hajjRegistrationStorageKey,
} from '@/lib/services/hajj-registration-form/registration-form-state';
import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import HajjRegistrationForm from '@/components/hajj/registration/HajjRegistrationForm';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjPhotoToolProps } from '@/components/hajj/photo-tool/HajjPhotoTool';
import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';

// Card #861: the two photos of the main booker are optional and sit in one collapsed block.

const api = vi.hoisted(() => ({
  createHajjDraftRequest: vi.fn(),
  uploadHajjDocumentRequest: vi.fn(),
  submitHajjRegistrationRequest: vi.fn(),
}));

vi.mock('@/lib/services/hajj-registration-form/registration-api-client', async (original) => ({
  ...(await original<object>()),
  ...api,
}));
vi.mock('@/hooks/hajj-photo/useDevicePhotos', () => ({
  useDevicePhotos: () => ({ photos: {}, isLoaded: true, isPersistent: true, save: vi.fn() }),
}));
// The photo tool needs a canvas; here one button crops and one hands over the finished file.
vi.mock('@/components/hajj/photo-tool/HajjPhotoTool', () => ({
  default: (props: HajjPhotoToolProps) => (
    <div data-embedded={props.isEmbedded || undefined}>
      <button type="button" onClick={() => props.onStepChange?.('crop')}>
        crop {props.kind}
      </button>
      <button type="button" onClick={() => void props.onReady?.(new File(['x'], 'p.png'))}>
        use {props.kind}
      </button>
    </div>
  ),
}));

const CONFIG: HajjRegistrationFormConfig = {
  orgSlug: 'test-org',
  seasonSlug: '2027',
  organizationName: 'Testreizen',
  organizationEmail: null,
  organizationPhone: null,
  whatsappNumber: null,
  maxPersons: 4,
  privacyUrl: 'https://example.test/privacy',
  passportCopyRequirement: 'optional',
  photoRequirement: 'optional',
  isOpen: true,
  isPreview: false,
  customQuestions: [],
  features: NO_HAJJ_FEATURES,
};

const QUESTION = 'Je foto is nog niet opgeslagen. Toch versturen zonder foto?';
const WITHOUT = 'Je kunt je ook zonder foto’s aanmelden.';
const ONE_OF_TWO = 'Je mag ook één van de twee doen.';
const OPEN = 'Foto’s nu klaarmaken';
const CLOSE = 'Inklappen';
const DRAFT_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const DRAFT = { id: DRAFT_ID, token: 'a'.repeat(48), createdAt: Date.now() };
const pathOf = (kind: string) =>
  `drafts/hajj/${DRAFT_ID}/0/${kind}_1.${kind === 'pasfoto' ? 'png' : 'jpg'}`;

async function renderForm(config: Partial<HajjRegistrationFormConfig> = {}) {
  const view = render(
    <HajjRegistrationForm config={{ ...CONFIG, ...config }} onRegistered={vi.fn()} />,
    { wrapper: await intlWrapper('nl') },
  );
  await screen.findByRole('button', { name: 'Aanmelding versturen' });
  return view;
}

async function fill({ consent = true } = {}) {
  await userEvent.type(screen.getByLabelText('Voornaam'), 'Ahmed');
  await userEvent.type(screen.getByLabelText('Achternaam'), 'Testboeker');
  await userEvent.click(screen.getByRole('radio', { name: 'Man' }));
  await userEvent.type(screen.getByLabelText('E-mailadres'), 'a@example.com');
  await userEvent.type(screen.getByLabelText('Telefoonnummer'), '0612345678');
  await userEvent.type(screen.getByLabelText('Paspoortnummer'), 'NX0011234');
  if (consent) {
    await userEvent.click(screen.getByRole('checkbox'));
  }
}

const send = () => userEvent.click(screen.getByRole('button', { name: 'Aanmelding versturen' }));
const open = () => userEvent.click(screen.getByRole('button', { name: OPEN }));
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const sentBody = () => api.submitHajjRegistrationRequest.mock.calls[0]![1];
const slot = (field: string) => document.getElementById(`hajj-${field}`)!;

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  api.createHajjDraftRequest.mockResolvedValue({ ok: true, draft: DRAFT });
  api.uploadHajjDocumentRequest.mockImplementation(async ({ kind }) => ({
    ok: true,
    path: pathOf(kind),
  }));
  api.submitHajjRegistrationRequest.mockResolvedValue({
    ok: true,
    registration_number: 'HAJJ-2027-00001',
  });
});

describe('the photo block', () => {
  it('is collapsed by default and says that the photos are optional', async () => {
    await renderForm();

    const toggle = screen.getByRole('button', { name: OPEN });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.getByRole('heading', { name: 'Maak je foto’s alvast klaar voor Nusuk' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Optioneel')).toBeInTheDocument();
    expect(screen.getByText(/Nusuk vraagt je pasfoto en paspoortkopie/)).toBeInTheDocument();
    expect(screen.getByText(WITHOUT)).toBeInTheDocument();
    expect(slot('photo_path')).not.toBeVisible();
    expect(screen.queryByRole('button', { name: 'use pasfoto' })).not.toBeInTheDocument();
    const content = document.getElementById(toggle.getAttribute('aria-controls')!);
    expect(content).toContainElement(slot('photo_path'));
  });

  it('opens and closes with its button', async () => {
    await renderForm();
    await open();

    expect(screen.getByRole('button', { name: CLOSE })).toHaveAttribute('aria-expanded', 'true');
    expect(slot('photo_path')).toBeVisible();
    expect(slot('passport_path')).toBeVisible();
    expect(screen.getByText(ONE_OF_TWO)).toBeInTheDocument();
    expect(within(slot('photo_path')).queryByText('(optioneel)')).not.toBeInTheDocument();
    expect(screen.queryByText(/niet bij de hand/)).not.toBeInTheDocument();
    expect(slot('photo_path').querySelector('[data-embedded]')).not.toBeNull();

    await press(CLOSE);
    expect(slot('photo_path')).not.toBeVisible();
  });

  it('asks for one slot without the "one of the two" line', async () => {
    await renderForm({ passportCopyRequirement: 'hidden' });
    await open();

    expect(screen.queryByText(ONE_OF_TWO)).not.toBeInTheDocument();
    expect(slot('passport_path')).toBeNull();
    expect(screen.getByText(WITHOUT)).toBeInTheDocument();
  });

  it('is not there when the season asks no photo', async () => {
    await renderForm({ passportCopyRequirement: 'hidden', photoRequirement: 'hidden' });

    expect(screen.queryByRole('button', { name: OPEN })).not.toBeInTheDocument();
    expect(screen.queryByText(WITHOUT)).not.toBeInTheDocument();
  });

  it('opens by itself when a restored form holds a photo', async () => {
    window.localStorage.setItem(
      hajjRegistrationStorageKey(CONFIG.orgSlug, CONFIG.seasonSlug),
      JSON.stringify({ ...createEmptyForm(), draft: DRAFT, photo_path: pathOf('pasfoto') }),
    );
    await renderForm();

    expect(screen.getByRole('button', { name: CLOSE })).toBeInTheDocument();
  });

  it('opens by itself when the restored photos expired', async () => {
    window.localStorage.setItem(
      hajjRegistrationStorageKey(CONFIG.orgSlug, CONFIG.seasonSlug),
      JSON.stringify({
        ...createEmptyForm(),
        draft: { ...DRAFT, createdAt: 0 },
        photo_path: pathOf('pasfoto'),
      }),
    );
    await renderForm();

    expect(screen.getByRole('button', { name: CLOSE })).toBeInTheDocument();
  });

  it('opens by itself when the server refuses a photo', async () => {
    api.submitHajjRegistrationRequest.mockResolvedValue({
      ok: false,
      code: 'INVALID',
      message: 'Controleer de gegevens.',
      fields: { photo_path: 'Voeg je pasfoto opnieuw toe.' },
    });
    await renderForm();
    await fill();
    await send();

    expect(await screen.findByRole('button', { name: CLOSE })).toBeInTheDocument();
    await press(CLOSE);
    await userEvent.click(screen.getByRole('link', { name: 'Voeg je pasfoto opnieuw toe.' }));
    expect(slot('photo_path')).toBeVisible();
  });
});

describe('sending', () => {
  it.each([
    ['no photo', [], null, null],
    ['only the passport photo', ['pasfoto'], pathOf('pasfoto'), null],
    ['only the passport copy', ['passport'], null, pathOf('passport')],
    ['both photos', ['pasfoto', 'passport'], pathOf('pasfoto'), pathOf('passport')],
  ])('goes out with %s', async (_case, kinds, photo, passport) => {
    await renderForm();
    await open();
    for (const kind of kinds) {
      await press(`use ${kind}`);
    }
    await fill();
    await send();

    expect(sentBody()).toMatchObject({ photo_path: photo, passport_path: passport });
  });

  it('still needs the consent', async () => {
    await renderForm();
    await fill({ consent: false });
    await send();

    expect(api.submitHajjRegistrationRequest).not.toHaveBeenCalled();
  });
});

describe('a photo that was chosen but not saved', () => {
  it('asks first; "Terug" keeps everything and goes to that slot', async () => {
    await renderForm();
    await open();
    await press('crop passport');
    await press(CLOSE);
    await fill();
    await send();

    expect(screen.getByRole('dialog', { name: QUESTION })).toBeInTheDocument();
    expect(api.submitHajjRegistrationRequest).not.toHaveBeenCalled();

    await press('Terug');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: CLOSE })).toBeInTheDocument();
    expect(slot('passport_path')).toHaveFocus();
    expect(screen.getByLabelText('Voornaam')).toHaveValue('Ahmed');
    expect(api.submitHajjRegistrationRequest).not.toHaveBeenCalled();
  });

  it('treats Escape as "Terug"', async () => {
    await renderForm();
    await open();
    await press('crop pasfoto');
    await fill();
    await send();
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(slot('photo_path')).toHaveFocus();
    expect(api.submitHajjRegistrationRequest).not.toHaveBeenCalled();
  });

  it('keeps the keyboard inside the question', async () => {
    await renderForm();
    await open();
    await press('crop pasfoto');
    await fill();
    await send();

    const back = screen.getByRole('button', { name: 'Terug' });
    const without = screen.getByRole('button', { name: 'Versturen zonder foto' });
    expect(back).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(without).toHaveFocus();
    await userEvent.tab();
    expect(back).toHaveFocus();
  });

  it('asks once for two open slots and sends without them', async () => {
    await renderForm();
    await open();
    await press('crop pasfoto');
    await press('crop passport');
    await fill();
    await send();
    await press('Versturen zonder foto');

    expect(api.submitHajjRegistrationRequest).toHaveBeenCalledTimes(1);
    expect(sentBody()).toMatchObject({ photo_path: null, passport_path: null });
  });

  it('still sends the other photo that was saved', async () => {
    await renderForm();
    await open();
    await press('use passport');
    await press('crop pasfoto');
    await fill();
    await send();
    await press('Versturen zonder foto');

    expect(sentBody()).toMatchObject({ photo_path: null, passport_path: pathOf('passport') });
  });

  it('does not ask after the photo was saved', async () => {
    await renderForm();
    await open();
    await press('crop pasfoto');
    await press('use pasfoto');
    await fill();
    await send();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sentBody()).toMatchObject({ photo_path: pathOf('pasfoto') });
  });

  it('shows the errors of the form before it asks', async () => {
    await renderForm();
    await open();
    await press('crop pasfoto');
    await send();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
