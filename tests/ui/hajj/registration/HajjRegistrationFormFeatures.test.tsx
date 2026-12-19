import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import HajjRegistrationForm from '@/components/hajj/registration/HajjRegistrationForm';
import { HajjCopyProvider } from '@/components/hajj/shell/HajjCopy';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';

vi.mock('@/hooks/hajj-photo/useDevicePhotos', () => ({
  useDevicePhotos: () => ({ photos: {}, isLoaded: true, isPersistent: true, save: vi.fn() }),
}));

// Card #763: the fields of the optional season features. A season with every feature off shows none.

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
  photoRequirement: 'hidden',
  isOpen: true,
  isPreview: false,
  customQuestions: [],
  features: NO_HAJJ_FEATURES,
};

async function renderForm(features = NO_HAJJ_FEATURES) {
  render(
    <HajjCopyProvider informal={false}>
      <HajjRegistrationForm config={{ ...CONFIG, features }} onRegistered={vi.fn()} />
    </HajjCopyProvider>,
    { wrapper: await intlWrapper('nl') },
  );
  await screen.findByRole('button', { name: /aanmelding/i });
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('registration form features', () => {
  it('shows none of the extra fields when every feature is off', async () => {
    await renderForm();
    expect(screen.queryByText('Voor wie meldt u aan?')).not.toBeInTheDocument();
    expect(screen.queryByText('Bericht bij bekende prijzen')).not.toBeInTheDocument();
    expect(screen.queryByText('Rolstoel', { exact: false })).not.toBeInTheDocument();
  });

  it('shows only the asked questions and the price updates', async () => {
    await renderForm({ ...NO_HAJJ_FEATURES, updates: true, questions: ['wheelchair'] });
    expect(
      screen.getByRole('group', { name: 'Heeft de reiziger een rolstoel nodig?' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Bericht bij bekende prijzen')).toBeInTheDocument();
    expect(screen.queryByText('Staat u al op Nusuk?')).not.toBeInTheDocument();
  });

  it('asks for the contact person only after "voor iemand anders"', async () => {
    await renderForm({ ...NO_HAJJ_FEATURES, other: true });
    expect(screen.queryByLabelText('Uw voornaam')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Voor iemand anders' }));
    expect(screen.getByLabelText('Uw voornaam')).toBeInTheDocument();
    expect(screen.getByLabelText('Wat is uw relatie tot de reiziger?')).toBeInTheDocument();
  });
});
