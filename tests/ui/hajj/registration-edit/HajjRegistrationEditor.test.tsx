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
  const client = new QueryClient();
  const editorOf = (shown: HajjRegistrationDetail) => (
    <QueryClientProvider client={client}>
      <HajjRegistrationEditor registration={shown} />
    </QueryClientProvider>
  );
  const view = render(editorOf(registration), { wrapper });
  /** The page read the registration again. */
  const refetched = (change: Partial<HajjRegistrationDetail>) =>
    view.rerender(editorOf({ ...registration, ...change }));
  return { client, refetched };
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

  it('says under a co-traveller’s e-mail field what happens without one', () => {
    renderEditor();

    expect(traveller('Medereiziger 1').getByLabelText('E-mailadres')).toHaveAccessibleDescription(
      'Zonder e-mailadres wordt de reiziger aan het account van de hoofdaanvrager gekoppeld.',
    );
    expect(
      traveller('Hoofdaanvrager').getByLabelText('E-mailadres'),
    ).not.toHaveAccessibleDescription();
  });

  it('saves everything in one request, with a room type per traveller', async () => {
    renderEditor();

    await userEvent.selectOptions(
      traveller('Medereiziger 1').getByLabelText('Kamertype (afwijkend)'),
      '4-persoons',
    );
    await userEvent.type(screen.getByLabelText('Nusuk-boekingsnummer'), 'NSK-9');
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

  it('marks a traveller who is no longer on the trip', () => {
    renderEditor({
      status: 'converted',
      persons: [detailPerson(), { ...COMPANION, isOffTrip: true }],
    });

    expect(
      screen.getByRole('group', { name: /^Medereiziger 1\s*Niet meer op de reis$/ }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Niet meer op de reis')).toHaveLength(1);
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

// Card #770: the save sends the complete list of travellers, so it must not overwrite what the
// customer changed after the organiser loaded the registration.
describe('HajjRegistrationEditor and a save by the customer in the meantime', () => {
  const LOADED_AT = '2026-12-20T10:00:00.123456+00:00';
  const LATER_AT = '2026-12-21T09:00:00.000000+00:00';
  const STALE =
    'De klant heeft de gegevens zojuist gewijzigd. Laad de registratie opnieuw en voer uw wijziging nogmaals door.';
  const reload = () => screen.queryByRole('button', { name: 'Registratie opnieuw laden' });

  it('sends the moment of the data the draft was started from', async () => {
    const { refetched } = renderEditor({ customerUpdatedAt: LOADED_AT });

    await userEvent.type(screen.getByLabelText('Nusuk-boekingsnummer'), 'NSK-9');
    refetched({ customerUpdatedAt: LATER_AT });
    await save();

    expect(sentBody().customerUpdatedAt).toBe(LOADED_AT);
  });

  it('sends the moment of what is on screen when nothing was changed yet', async () => {
    const { refetched } = renderEditor({ customerUpdatedAt: null });

    refetched({ customerUpdatedAt: LATER_AT });
    await save();

    expect(sentBody().customerUpdatedAt).toBe(LATER_AT);
  });

  it('offers to reload, which shows the stored registration again', async () => {
    mocks.send.mockResolvedValue({
      ok: false,
      status: 409,
      code: 'CHANGED_BY_CUSTOMER',
      message: STALE,
      fields: [],
    });
    const { client, refetched } = renderEditor({ customerUpdatedAt: LOADED_AT });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    await userEvent.type(screen.getByLabelText('Nusuk-boekingsnummer'), 'NSK-9');
    expect(reload()).not.toBeInTheDocument();

    await save();
    expect(await screen.findByRole('alert')).toHaveTextContent(STALE);
    refetched({ customerUpdatedAt: LATER_AT, nusukReference: 'VAN-KLANT' });
    await userEvent.click(reload()!);

    expect(invalidate).toHaveBeenCalled();
    expect(screen.getByLabelText('Nusuk-boekingsnummer')).toHaveValue('VAN-KLANT');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    mocks.send.mockResolvedValue({ ok: true, data: { ok: true } });
    await save();
    expect(mocks.send.mock.calls[1][2].customerUpdatedAt).toBe(LATER_AT);
  });
});
