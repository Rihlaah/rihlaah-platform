import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjRegistrationEditor from '@/components/hajj/registration-edit/HajjRegistrationEditor';

import { detailPerson, registrationDetail } from '../../../stubs/hajj-detail';
import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

const wrapper = await intlWrapper('nl');

// Card #770: the organiser changes a registration until the conversion, in one save. A refusal of
// the server is shown at the field it is about.

const mocks = vi.hoisted(() => ({ send: vi.fn(), packages: vi.fn() }));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({ sendHajjRequest: mocks.send }));
vi.mock('@/hooks/queries/useHajjPackages', () => ({ useHajjPackages: mocks.packages }));

const PACKAGES = [
  { id: 'pack-a', name: 'Pakket A', roomTypes: ['2-persoons', '4-persoons'], isActive: true },
  { id: 'pack-b', name: 'Pakket B', roomTypes: ['4-persoons'], isActive: true },
  { id: 'pack-old', name: 'Oud pakket', roomTypes: ['2-persoons'], isActive: false },
];

const COMPANION = detailPerson({
  id: 'person-2',
  isMainApplicant: false,
  relationship: 'partner',
  firstName: 'Omar',
  gender: 'male',
  passportNumber: 'AB7654321',
});

function renderEditor(overrides: Partial<HajjRegistrationDetail> = {}) {
  const registration = registrationDetail({
    packageId: 'pack-a',
    roomType: '2-persoons',
    persons: [detailPerson(), COMPANION],
    ...overrides,
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HajjRegistrationEditor registration={registration} />
    </QueryClientProvider>,
    { wrapper },
  );
}

const traveller = (name: string) => within(screen.getByRole('group', { name }));
const save = () => userEvent.click(screen.getByRole('button', { name: 'Wijzigingen opslaan' }));
const sentBody = () => mocks.send.mock.calls[0][2];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.packages.mockReturnValue({ data: { packages: PACKAGES, trips: [] } });
  mocks.send.mockResolvedValue({ ok: true, data: { ok: true } });
});

describe('HajjRegistrationEditor', () => {
  it('shows the stored details of the contact and every traveller', () => {
    renderEditor();

    expect(traveller('Contactpersoon').getByLabelText('Voornaam')).toHaveValue('Contact');
    expect(traveller('Hoofdaanvrager').getByLabelText('Paspoortnummer')).toHaveValue('NX1234567');
    expect(traveller('Medereiziger 1').getByLabelText('Voornaam')).toHaveValue('Omar');
    expect(screen.getByLabelText('Pakket')).toHaveValue('pack-a');
  });

  it('saves everything in one request, with a room type per traveller', async () => {
    renderEditor();

    await userEvent.selectOptions(
      traveller('Medereiziger 1').getByLabelText('Kamertype'),
      '4-persoons',
    );
    await userEvent.type(screen.getByLabelText('Nusuk-referentie'), 'NSK-9');
    await save();

    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(mocks.send.mock.calls[0].slice(0, 2)).toEqual([
      '/api/organizer/hajj/registrations/reg-1',
      'PATCH',
    ]);
    expect(sentBody()).toMatchObject({
      contact: { firstName: 'Contact' },
      packageId: 'pack-a',
      nusukReference: 'NSK-9',
      persons: [
        { id: 'person-1', isMainApplicant: true, roomType: '2-persoons' },
        { id: 'person-2', isMainApplicant: false, roomType: '4-persoons' },
      ],
    });
    expect(await screen.findByText('De wijzigingen zijn opgeslagen.')).toBeInTheDocument();
  });

  it('adds a traveller as a new person and stops at the maximum of the season', async () => {
    renderEditor({ season: { id: 's2', slug: 's', name: 'Hadj', maxPersons: 3 } });

    await userEvent.click(screen.getByRole('button', { name: 'Medereiziger toevoegen' }));
    expect(screen.getByRole('button', { name: 'Medereiziger toevoegen' })).toBeDisabled();
    await userEvent.type(traveller('Medereiziger 2').getByLabelText('Voornaam'), 'Sara');
    await save();

    expect(sentBody().persons[2]).toMatchObject({
      id: null,
      isMainApplicant: false,
      firstName: 'Sara',
    });
  });

  it('removes a traveller', async () => {
    renderEditor();

    await userEvent.click(
      traveller('Medereiziger 1').getByRole('button', { name: 'Medereiziger verwijderen' }),
    );
    await save();

    expect(sentBody().persons).toHaveLength(1);
    expect(
      traveller('Hoofdaanvrager').queryByRole('button', { name: 'Medereiziger verwijderen' }),
    ).not.toBeInTheDocument();
  });

  it('offers the room types of the package and drops one the new package does not have', async () => {
    renderEditor();

    const packageSelect = screen.getByLabelText('Pakket');
    expect(within(packageSelect).queryByText('Oud pakket')).not.toBeInTheDocument();
    await userEvent.selectOptions(packageSelect, 'pack-b');
    await save();

    expect(sentBody()).toMatchObject({
      packageId: 'pack-b',
      roomType: '',
      persons: [{ roomType: '' }, { roomType: '' }],
    });
  });

  it('keeps showing a package that is no longer offered when it is the stored one', () => {
    renderEditor({ packageId: 'pack-old' });

    expect(screen.getByLabelText('Pakket')).toHaveValue('pack-old');
  });

  it.each([
    ['INVALID_PAYLOAD', ['persons.1.firstName'], 'Controleer dit veld.'],
    ['DUPLICATE_PASSPORT', [], 'Dit paspoortnummer is al aangemeld.'],
  ])('shows a %s refusal at the field of the traveller', async (code, fields, fieldText) => {
    mocks.send.mockResolvedValue({
      ok: false,
      status: 409,
      code,
      message: code === 'DUPLICATE_PASSPORT' ? fieldText : 'Niet opgeslagen.',
      fields,
    });
    renderEditor();
    const passport = traveller('Medereiziger 1').getByLabelText('Paspoortnummer');
    await userEvent.clear(passport);
    await userEvent.type(passport, 'ZZ0000001');

    await save();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    const label = code === 'DUPLICATE_PASSPORT' ? 'Paspoortnummer' : 'Voornaam';
    const field = traveller('Medereiziger 1').getByLabelText(label);
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription(fieldText);
    expect(traveller('Hoofdaanvrager').getByLabelText(label)).not.toHaveAttribute('aria-invalid');
    expect(passport).toHaveValue('ZZ0000001');
  });

  it.each([
    ['INVALID_ROOM_TYPE', 'Kamertype'],
    ['PACKAGE_NOT_FOUND', 'Pakket'],
  ])('marks the field a %s refusal is about', async (code, label) => {
    mocks.send.mockResolvedValue({ ok: false, status: 422, code, message: 'Nee.', fields: [] });
    renderEditor();

    await save();

    const section = traveller('Pakket en kamer');
    expect(await section.findByLabelText(label)).toHaveAttribute('aria-invalid', 'true');
  });

  it('says that saving failed when there is no answer', async () => {
    mocks.send.mockRejectedValue(new Error('offline'));
    renderEditor();

    await save();

    expect(await screen.findByRole('alert')).toHaveTextContent('Opslaan is niet gelukt.');
  });

  it('is read-only after the conversion', () => {
    renderEditor({ status: 'converted' });

    expect(traveller('Contactpersoon').getByLabelText('Voornaam')).toBeDisabled();
    expect(traveller('Medereiziger 1').getByLabelText('Paspoortnummer')).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: /opslaan|toevoegen|verwijderen/i }),
    ).not.toBeInTheDocument();
  });
});
