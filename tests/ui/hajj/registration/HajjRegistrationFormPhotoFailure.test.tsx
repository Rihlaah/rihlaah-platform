import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import HajjRegistrationForm from '@/components/hajj/registration/HajjRegistrationForm';
import RegistrationConfirmation from '@/components/hajj/registration/RegistrationConfirmation';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { PhotoSlotProps } from '@/components/hajj/device-photos/PhotoSlot';
import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';

// A photo that fails to upload for a technical reason must not stop the registration.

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
// The photo tool needs a canvas; here one button hands over a finished file.
vi.mock('@/components/hajj/device-photos/PhotoSlot', () => ({
  PHOTO_SLOT_BOX: '',
  EMBEDDED_SLOT_BOX: '',
  default: (props: PhotoSlotProps) => (
    <section>
      {props.header}
      <button type="button" onClick={() => void props.onUse(new File(['x'], 'p.png'))}>
        use {props.kind}
      </button>
      {props.children}
    </section>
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
  passportCopyRequirement: 'hidden',
  photoRequirement: 'optional',
  isOpen: true,
  isPreview: false,
  customQuestions: [],
  features: NO_HAJJ_FEATURES,
};

const NOT_SENT = /Het versturen van je pasfoto is niet gelukt/;
const onRegistered = vi.fn();

async function renderForm() {
  const view = render(<HajjRegistrationForm config={CONFIG} onRegistered={onRegistered} />, {
    wrapper: await intlWrapper('nl'),
  });
  await screen.findByRole('button', { name: /aanmelding/i });
  return view;
}

async function usePasfoto() {
  await userEvent.click(screen.getByRole('button', { name: 'Foto’s nu klaarmaken' }));
  await userEvent.click(screen.getByRole('button', { name: 'use pasfoto' }));
}

async function fillAndSend() {
  await userEvent.type(screen.getByLabelText('Voornaam'), 'Ahmed');
  await userEvent.type(screen.getByLabelText('Achternaam'), 'Testboeker');
  await userEvent.click(screen.getByRole('radio', { name: 'Man' }));
  await userEvent.type(screen.getByLabelText('E-mailadres'), 'a@example.com');
  await userEvent.type(screen.getByLabelText('Telefoonnummer'), '0612345678');
  await userEvent.type(screen.getByLabelText('Paspoortnummer'), 'NX0011234');
  await userEvent.click(screen.getByRole('checkbox'));
  await userEvent.click(screen.getByRole('button', { name: 'Aanmelding versturen' }));
}

function uploadFails(failure: Record<string, unknown>) {
  api.uploadHajjDocumentRequest.mockResolvedValue({ ok: false, message: 'mislukt', ...failure });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  api.createHajjDraftRequest.mockResolvedValue({
    ok: true,
    draft: { id: 'draft-1', token: 'a'.repeat(48), createdAt: Date.now() },
  });
  api.submitHajjRegistrationRequest.mockResolvedValue({
    ok: true,
    registration_number: 'HAJJ-2027-00001',
  });
});

describe('a photo that fails to upload', () => {
  it('says so, survives a reload and lets the registration go out', async () => {
    uploadFails({ status: 500, code: 'INTERNAL' });
    const first = await renderForm();
    await usePasfoto();
    expect(await screen.findByText(NOT_SENT)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Opnieuw proberen' })).toBeInTheDocument();

    first.unmount();
    await renderForm();
    expect(screen.getByText(NOT_SENT)).toBeInTheDocument();
    expect(screen.getByText(/Kies dan je foto opnieuw/)).toBeInTheDocument();

    await fillAndSend();
    expect(api.submitHajjRegistrationRequest.mock.calls[0]![1]).toMatchObject({
      photo_path: null,
      photos_failed: ['photo_path'],
    });
    expect(onRegistered).toHaveBeenCalledWith(
      expect.objectContaining({ missingPhotos: ['photo_path'] }),
    );
  });

  it('clears after a successful retry', async () => {
    uploadFails({ status: 0, code: 'NETWORK' });
    await renderForm();
    await usePasfoto();
    api.uploadHajjDocumentRequest.mockResolvedValue({
      ok: true,
      path: 'drafts/hajj/draft-1/0/pasfoto_1.png',
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Opnieuw proberen' }));

    expect(screen.queryByText(NOT_SENT)).not.toBeInTheDocument();
  });

  it('reports nothing as failed after a refused picture', async () => {
    uploadFails({ status: 422, code: 'INVALID', reason: 'invalid_file', message: 'Geen PNG.' });
    await renderForm();
    await usePasfoto();
    expect(await screen.findByText('Geen PNG.')).toBeInTheDocument();

    await fillAndSend();
    expect(screen.queryByText(NOT_SENT)).not.toBeInTheDocument();
    expect(api.submitHajjRegistrationRequest.mock.calls[0]![1]).not.toHaveProperty('photos_failed');
  });
});

describe('the confirmation', () => {
  it('says which photo is still needed, and nothing when all arrived', async () => {
    const wrapper = await intlWrapper('nl');
    const { rerender } = render(
      <RegistrationConfirmation
        registrationNumber="HAJJ-2027-00001"
        organizationName="Testreizen"
        missingPhotos={['photo_path']}
      />,
      { wrapper },
    );
    expect(screen.getByText(/je pasfoto is nog niet bij ons/)).toBeInTheDocument();
    rerender(
      <RegistrationConfirmation
        registrationNumber="HAJJ-2027-00001"
        organizationName="Testreizen"
      />,
    );
    expect(screen.queryByText(/nog niet bij ons/)).not.toBeInTheDocument();
  });
});
