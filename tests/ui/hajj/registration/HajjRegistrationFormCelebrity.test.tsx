import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import HajjRegistrationForm from '@/components/hajj/registration/HajjRegistrationForm';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';

// The Celebrity Hajj form behaves like the one on celebrityhajj.nl: the text fields stop at the
// site's lengths, and the confirmation names every photo we did not get, also a skipped one.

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

async function renderForm(config: Partial<HajjRegistrationFormConfig> = {}) {
  const onRegistered = vi.fn();
  render(<HajjRegistrationForm config={{ ...CONFIG, ...config }} onRegistered={onRegistered} />, {
    wrapper: await intlWrapper('nl'),
  });
  await screen.findByRole('button', { name: 'Aanmelding versturen' });
  return onRegistered;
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

async function sendWithoutPhotos(config: Partial<HajjRegistrationFormConfig>) {
  const onRegistered = await renderForm(config);
  await fill();
  await userEvent.click(screen.getByRole('button', { name: 'Aanmelding versturen' }));
  return onRegistered.mock.calls[0]![0];
}

const maxLengthOf = (label: string) => screen.getByLabelText(label).getAttribute('maxlength');

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  api.submitHajjRegistrationRequest.mockResolvedValue({
    ok: true,
    registration_number: 'HAJJ-2027-00001',
  });
});

describe('the text fields', () => {
  it.each([
    ['Voornaam', '100'],
    ['Achternaam', '100'],
    ['E-mailadres', '254'],
    ['Telefoonnummer', '20'],
    ['Paspoortnummer', '30'],
  ])('stops %s at %s characters in the Celebrity Hajj form', async (label, length) => {
    await renderForm({ isCelebrityStyle: true });
    expect(maxLengthOf(label)).toBe(length);
  });

  it('leaves the other forms as they were', async () => {
    await renderForm();
    expect(maxLengthOf('Voornaam')).toBeNull();
    expect(maxLengthOf('E-mailadres')).toBeNull();
    expect(maxLengthOf('Telefoonnummer')).toBeNull();
  });
});

describe('a registration without photos', () => {
  it('names every photo the season takes in the Celebrity Hajj form', async () => {
    const registered = await sendWithoutPhotos({ isCelebrityStyle: true });
    expect(registered.missingPhotos).toEqual(['photo_path', 'passport_path']);
  });

  it('does not name a photo the season does not take', async () => {
    const registered = await sendWithoutPhotos({
      isCelebrityStyle: true,
      passportCopyRequirement: 'hidden',
    });
    expect(registered.missingPhotos).toEqual(['photo_path']);
  });

  it('names nothing when the season takes no photo', async () => {
    const registered = await sendWithoutPhotos({
      isCelebrityStyle: true,
      passportCopyRequirement: 'hidden',
      photoRequirement: 'hidden',
    });
    expect(registered.missingPhotos).toBeUndefined();
  });

  it('sends the server what it always did', async () => {
    await sendWithoutPhotos({ isCelebrityStyle: true });
    expect(api.submitHajjRegistrationRequest.mock.calls[0]![1]).not.toHaveProperty('photos_failed');
  });

  it('keeps naming only failed uploads in the other forms', async () => {
    const registered = await sendWithoutPhotos({});
    expect(registered.missingPhotos).toBeUndefined();
  });
});
