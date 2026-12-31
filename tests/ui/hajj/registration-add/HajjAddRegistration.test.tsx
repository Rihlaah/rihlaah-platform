import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjAddRegistration from '@/components/hajj/registration-add/HajjAddRegistration';

import { intlWrapper } from '../../../stubs/intl-wrapper';

const wrapper = await intlWrapper('nl');

// Card #770: "Registratie toevoegen" asks only the main applicant's contact details and passport.
// Card #764: it can ask for the package right away, and says at the field what is wrong.
// Card #860: only when the organiser ticks that; the sale may not have started yet.

const mocks = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({ sendHajjRequest: mocks.send }));

const REGISTRATIONS = '/api/organizer/hajj/registrations';
const ADDED = { ok: true, data: { id: 'reg-9', registrationNumber: 'HAJ-9' } };
const SUBMIT = 'Registratie toevoegen';

function renderAdd() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HajjAddRegistration seasonSlug="hadj-2027" />
    </QueryClientProvider>,
    { wrapper },
  );
}

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const askPackage = () => screen.getByRole('checkbox', { name: /Stuur direct de pakketvraag/ });
const submit = () => userEvent.click(screen.getAllByRole('button', { name: SUBMIT })[1]);

async function fill(label: string, value: string) {
  await userEvent.clear(screen.getByLabelText(label));
  await userEvent.type(screen.getByLabelText(label), value);
}

async function fillForm() {
  await click(SUBMIT);
  await fill('Voornaam', 'Aisha');
  await fill('Achternaam', 'Jansen');
  await userEvent.click(screen.getByRole('radio', { name: 'Vrouw' }));
  await fill('E-mailadres', 'aisha@example.com');
  await fill('Telefoonnummer', '06 1234 5678');
  await fill('Paspoortnummer', 'NX1234567');
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.send.mockResolvedValue(ADDED);
});

describe('HajjAddRegistration', () => {
  it('adds the registration for the shown season and asks for the package', async () => {
    renderAdd();
    await fillForm();
    await userEvent.click(askPackage());

    await submit();

    expect(
      await screen.findByRole('dialog', { name: 'Aanmelding HAJ-9 is toegevoegd.' }),
    ).toBeInTheDocument();
    expect(mocks.send.mock.calls).toEqual([
      [
        REGISTRATIONS,
        'POST',
        {
          season: 'hadj-2027',
          firstName: 'Aisha',
          lastName: 'Jansen',
          gender: 'female',
          email: 'aisha@example.com',
          phone: '+31612345678',
          passportNumber: 'NX1234567',
        },
      ],
      [`${REGISTRATIONS}/reg-9/package-link`, 'POST', { step: 'package_check' }],
    ]);
    expect(screen.getByRole('status')).toHaveTextContent(
      'De pakketvraag is gestuurd naar aisha@example.com.',
    );
    expect(screen.getByRole('link', { name: 'Aanmelding openen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/registraties/reg-9',
    );
  });

  it('sends no mail unless that is ticked', async () => {
    renderAdd();
    await fillForm();
    expect(askPackage()).not.toBeChecked();

    await submit();

    expect(await screen.findByRole('status')).toHaveTextContent('Er is nog geen mail gestuurd');
    expect(mocks.send).toHaveBeenCalledTimes(1);
  });

  it('says that the registration is there when only the mail failed', async () => {
    mocks.send.mockResolvedValueOnce(ADDED).mockRejectedValueOnce(new Error('offline'));
    renderAdd();
    await fillForm();
    await userEvent.click(askPackage());

    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('is niet verstuurd');
    await click('Vraag of klant een pakket heeft gekocht');
    expect(mocks.send).toHaveBeenLastCalledWith(`${REGISTRATIONS}/reg-9/package-link`, 'POST', {
      step: 'package_check',
    });
  });

  it.each([
    [
      '6 4587 18828',
      'Dit nummer heeft 11 cijfers. Een Nederlands mobiel nummer heeft er 10, zoals 06 1234 5678.',
    ],
    ['+31 6 1', 'Vul een geldig telefoonnummer in, zoals 06 1234 5678.'],
  ])('says what is wrong with the phone number %s', async (typed, message) => {
    renderAdd();
    await fillForm();
    await fill('Telefoonnummer', typed);

    await submit();

    expect(screen.getByLabelText('Telefoonnummer')).toHaveAccessibleDescription(message);
    expect(screen.getByLabelText('Telefoonnummer')).toHaveFocus();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('shows the Dutch country code until another one is typed', async () => {
    renderAdd();
    await click(SUBMIT);
    expect(screen.getByText('NL +31')).toBeInTheDocument();

    await fill('Telefoonnummer', '+32 470 12 34 56');

    expect(screen.queryByText('NL +31')).not.toBeInTheDocument();
  });

  it('marks what is not filled in', async () => {
    renderAdd();
    await click(SUBMIT);

    await submit();

    expect(screen.getAllByText('Vul dit veld in.')).toHaveLength(6);
    expect(screen.getByLabelText('Voornaam')).toHaveFocus();
  });

  it('says at the passport number that it is used, and keeps what was typed', async () => {
    const message = 'Het paspoortnummer NX1234567 van Aisha Jansen is al gebruikt.';
    mocks.send.mockResolvedValue({
      ok: false,
      status: 409,
      code: 'DUPLICATE_PASSPORT',
      message,
      fields: ['passportNumber'],
    });
    renderAdd();
    await fillForm();

    await submit();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText('Paspoortnummer')).toHaveAccessibleDescription(message);
    expect(screen.getByLabelText('Voornaam')).toHaveValue('Aisha');
  });

  it('shows a refusal that belongs to no field', async () => {
    mocks.send.mockRejectedValue(new Error('offline'));
    renderAdd();
    await fillForm();

    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('Toevoegen is niet gelukt');
  });

  it('starts empty again after closing', async () => {
    renderAdd();
    await fillForm();

    await click('Annuleren');
    await click(SUBMIT);

    expect(screen.getByLabelText('Voornaam')).toHaveValue('');
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
