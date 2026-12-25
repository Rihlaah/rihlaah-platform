import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjAddRegistration from '@/components/hajj/registration-add/HajjAddRegistration';

import { intlWrapper } from '../../../stubs/intl-wrapper';

const wrapper = await intlWrapper('nl');

// Card #770: "Registratie toevoegen" asks only the main applicant's contact details and passport.

const mocks = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({ sendHajjRequest: mocks.send }));

function renderAdd() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HajjAddRegistration seasonSlug="hadj-2027" />
    </QueryClientProvider>,
    { wrapper },
  );
}

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const fill = (label: string, value: string) => userEvent.type(screen.getByLabelText(label), value);

async function fillForm() {
  await click('Registratie toevoegen');
  await fill('Voornaam', 'Aisha');
  await fill('Achternaam', 'Jansen');
  await userEvent.selectOptions(screen.getByLabelText('Geslacht'), 'female');
  await fill('E-mailadres', 'aisha@example.com');
  await fill('Telefoonnummer', '0612345678');
  await fill('Paspoortnummer', 'NX1234567');
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.send.mockResolvedValue({ ok: true, data: { id: 'reg-9', registrationNumber: 'HAJ-9' } });
});

describe('HajjAddRegistration', () => {
  it('adds the registration for the shown season and links to it', async () => {
    renderAdd();
    await fillForm();

    await click('Toevoegen');

    expect(mocks.send).toHaveBeenCalledWith('/api/organizer/hajj/registrations', 'POST', {
      season: 'hadj-2027',
      firstName: 'Aisha',
      lastName: 'Jansen',
      gender: 'female',
      email: 'aisha@example.com',
      phone: '0612345678',
      passportNumber: 'NX1234567',
    });
    expect(await screen.findByText('Aanmelding HAJ-9 is toegevoegd.')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Vraag of klant een pakket heeft gekocht' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Aanmelding openen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/registraties/reg-9',
    );
  });

  it('keeps what was typed and marks the refused field', async () => {
    mocks.send.mockResolvedValue({
      ok: false,
      status: 409,
      code: 'DUPLICATE_PASSPORT',
      message: 'Dit paspoortnummer is al aangemeld.',
      fields: ['passportNumber'],
    });
    renderAdd();
    await fillForm();

    await click('Toevoegen');

    expect(await screen.findByRole('alert')).toHaveTextContent('al aangemeld');
    expect(screen.getByLabelText('Paspoortnummer')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Voornaam')).toHaveValue('Aisha');
  });

  it('starts empty again after closing', async () => {
    renderAdd();
    await fillForm();

    await click('Sluiten');
    await click('Registratie toevoegen');

    expect(screen.getByLabelText('Voornaam')).toHaveValue('');
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
