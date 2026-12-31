import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePhotoSubject } from '@/components/hajj/photo-tool/PhotoSubject';

import { CHILD_PERSON_ID, PACKAGE_TOKEN, packagePerson } from '../../../stubs/hajj-package';
import {
  convertedView,
  detailsView,
  fakePackageApi,
  loaded,
  openView,
  renderPackagePage,
} from '../../../stubs/hajj-package-page';

// Cards #768 and #830: step 2 of the personal package page, the form with the details.

vi.mock('posthog-js', () => ({ default: { stopSessionRecording: vi.fn() } }));
vi.mock('@/lib/observability/posthog/posthog-client', () => ({ isPosthogActive: () => false }));
// The photo tool has its own tests; here it hands over a finished file.
vi.mock('@/components/hajj/photo-tool/HajjPhotoTool', () => ({
  default: function PhotoTool(props: { kind: string; onReady: (file: File) => unknown }) {
    const { kind, onReady } = props;
    return (
      <button
        type="button"
        data-subject={usePhotoSubject()}
        onClick={() => onReady(new File(['x'], 'x', { type: 'image/png' }))}
      >
        {`tool-${kind}`}
      </button>
    );
  },
}));

const SUBMITTED_AT = '2026-12-26T10:00:00+00:00';
const user = () => userEvent.setup();
let api: ReturnType<typeof fakePackageApi>;

beforeEach(() => {
  window.sessionStorage.clear();
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
  // jsdom has no layout, so it cannot scroll.
  Element.prototype.scrollIntoView = vi.fn();
  api = fakePackageApi();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The page of a customer who reported this many travellers besides themselves. */
const withCompanions = (count: number) =>
  detailsView({ registration: { reported_person_count: count + 1 } });

async function openForm(view = detailsView()) {
  api.answers.open = { body: view };
  await renderPackagePage();
  await loaded();
  // Details that were saved before are summarised first.
  const edit = screen.queryByRole('button', { name: /^(Aanpassen|Verder invullen)$/ });
  if (edit) {
    await user().click(edit);
  }
}

const traveller = (number: number) =>
  within(screen.getByRole('region', { name: `Medereiziger ${number}` }));
const ownDetails = () => within(screen.getByRole('region', { name: 'Je gegevens' }));
const save = () =>
  user().click(screen.getByRole('button', { name: /^(Gegevens indienen|Opslaan)$/ }));
const keep = () => user().click(screen.getByRole('button', { name: 'Tussentijds opslaan' }));

const emailOf = (number: number) => traveller(number).getByLabelText('E-mailadres');
const noEmailOf = (number: number) =>
  traveller(number).getByRole('checkbox', {
    name: 'Deze reiziger heeft geen eigen e-mailadres',
  });

/** The whole value at once: typing it key by key is too slow in a busy test run. */
const write = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

async function fillRequired(number: number) {
  write(traveller(number).getByLabelText('Voornaam (zoals in paspoort)'), 'Amina');
  write(traveller(number).getByLabelText('Achternaam (zoals in paspoort)'), 'Haddad');
  await user().click(traveller(number).getByRole('radio', { name: 'Vrouw' }));
  write(traveller(number).getByLabelText('Paspoortnummer'), `nc 12345${number}`);
  write(emailOf(number), `amina${number}@example.test`);
}

describe('what is known', () => {
  it('shows the package and number of persons of step 1, and no choice of package', async () => {
    await openForm(detailsView({ registration: { reported_person_count: 1 } }));

    expect(screen.getByText('Comfort')).toBeInTheDocument();
    expect(screen.getByText(/1 persoon/)).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Comfort/ })).not.toBeInTheDocument();
  });

  it('shows what the organization already knows as plain text', async () => {
    await openForm();

    expect(ownDetails().getByText('Yusuf El Amrani')).toBeInTheDocument();
    expect(ownDetails().getByText('yusuf@example.test')).toBeInTheDocument();
  });

  it('shows the known passport number in a field that can be corrected', async () => {
    await openForm();

    expect(ownDetails().getByRole('textbox', { name: 'Paspoortnummer' })).toHaveValue('NX123456');
  });
});

describe('a registration without a passport number', () => {
  const withoutNumber = () => detailsView({ persons: [packagePerson({ passport_number: null })] });

  it('asks for the number before the details are handed in', async () => {
    await openForm(withoutNumber());

    await save();

    const field = ownDetails().getByRole('textbox', { name: 'Paspoortnummer' });
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription('Vul het paspoortnummer in (letters en cijfers).');
    expect(api.callsOf('save')).toHaveLength(0);
  });

  it('sends the number the customer fills in', async () => {
    api.answers.save = { body: detailsView() };
    await openForm(withoutNumber());

    write(ownDetails().getByRole('textbox', { name: 'Paspoortnummer' }), 'nx 765 4321');
    await save();

    await waitFor(() => expect(api.callsOf('save')).toHaveLength(1));
    expect(api.bodyOf('save')).toMatchObject({
      main_applicant: { passport_number: 'nx 765 4321' },
    });
  });
});

describe('saving', () => {
  it('sends the whole form and shows the summary', async () => {
    api.answers.save = {
      body: detailsView({ registration: { details_submitted_at: SUBMITTED_AT } }),
    };
    await openForm();

    await user().type(screen.getByLabelText('Nusuk-boekingsnummer'), 'NSK-77');
    fireEvent.change(ownDetails().getByLabelText('Geboortedatum'), {
      target: { value: '1980-02-03' },
    });
    await user().selectOptions(ownDetails().getByLabelText('Nationaliteit'), 'NL');
    await user().type(screen.getByLabelText('Straat'), 'Kerkstraat');
    await user().type(screen.getByLabelText('Naam noodcontact'), 'Salma');
    await save();

    // The long form is gone: the confirmation takes the focus, which also scrolls it into view.
    expect(await screen.findByText('Je gegevens zijn opgeslagen.')).toHaveFocus();
    expect(api.bodyOf('save')).toMatchObject({
      token: PACKAGE_TOKEN,
      submit: true,
      room_type: null,
      nusuk_reference: 'NSK-77',
      main_applicant: { date_of_birth: '1980-02-03', nationality: 'NL' },
      address: { street: 'Kerkstraat', country_code: 'NL' },
      emergency: { name: 'Salma' },
      companions: [],
    });
    expect(api.bodyOf('save')).not.toHaveProperty('package_id');
    expect(screen.getByRole('button', { name: 'Aanpassen' })).toBeInTheDocument();
  });

  it('keeps the details for later without handing them in', async () => {
    const kept = { package_reported_at: '2026-12-26T09:00:00Z', customer_updated_at: SUBMITTED_AT };
    api.answers.save = { body: detailsView({ registration: kept }) };
    await openForm(detailsView({ registration: { reported_person_count: 3 } }));
    await fillRequired(2);

    await keep();

    expect(
      await screen.findByText('Je gegevens zijn bewaard, maar nog niet ingediend.'),
    ).toHaveFocus();
    // The blank first place is sent too: the place in the list tells who it is.
    expect(api.bodyOf('save')).toMatchObject({ submit: false });
    expect(api.bodyOf('save').companions).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Verder invullen' })).toBeInTheDocument();
  });

  it('keeps a traveller of whom only the name is known, at the same place', async () => {
    api.answers.save = { body: withCompanions(2) };
    await openForm(withCompanions(2));
    write(traveller(2).getByLabelText('Voornaam (zoals in paspoort)'), 'Amina');

    await keep();

    await waitFor(() => expect(api.callsOf('save')).toHaveLength(1));
    expect(api.bodyOf('save').companions).toMatchObject([
      { first_name: '' },
      { first_name: 'Amina', gender: '' },
    ]);
  });

  it('offers only "Opslaan" once the details were handed in', async () => {
    await openForm(detailsView({ registration: { details_submitted_at: SUBMITTED_AT } }));

    expect(screen.getByRole('button', { name: 'Opslaan' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tussentijds opslaan' })).not.toBeInTheDocument();
  });

  it('reads the registration again when step 1 was undone meanwhile', async () => {
    api.answers.save = { status: 409, body: { code: 'PACKAGE_NOT_REPORTED', error: 'Eerst' } };
    await openForm();
    api.answers.open = { body: openView() };

    await save();

    expect(
      await screen.findByRole('button', { name: /^Ik heb een pakket gekocht/ }),
    ).toBeInTheDocument();
  });

  it('asks for the required fields of a traveller, and accepts them once filled', async () => {
    await openForm(withCompanions(1));

    await save();

    expect(traveller(1).getByText('Vul de voornaam in zoals in het paspoort.')).toBeInTheDocument();
    expect(traveller(1).getByText('Kies man of vrouw.')).toBeInTheDocument();
    expect(api.callsOf('save')).toHaveLength(0);

    await fillRequired(1);
    await save();

    await waitFor(() => expect(api.callsOf('save')).toHaveLength(1));
    expect(api.bodyOf('save').companions[0]).toMatchObject({
      person_type: 'adult',
      first_name: 'Amina',
      gender: 'female',
    });
  });

  it('never fills in the main applicant’s e-mail address for a traveller', async () => {
    await openForm(withCompanions(1));
    expect(emailOf(1)).toHaveValue('');
    expect(traveller(1).getByLabelText('Telefoonnummer (optioneel)')).toHaveValue('');

    await fillRequired(1);
    await save();

    await waitFor(() => expect(api.callsOf('save')).toHaveLength(1));
    expect(api.bodyOf('save').companions[0]).toMatchObject({
      email: 'amina1@example.test',
      phone: '',
    });
  });

  it('shows the server’s reason when it refuses', async () => {
    api.answers.save = {
      status: 409,
      body: { code: 'DUPLICATE', error: 'Dit paspoortnummer is al gebruikt.' },
    };
    await openForm();

    await save();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Dit paspoortnummer is al gebruikt.',
    );
    expect(screen.getByRole('button', { name: 'Gegevens indienen' })).toBeEnabled();
  });

  it('links the server’s reason at a field to that field', async () => {
    const reason = 'Dit e-mailadres is al gebruikt.';
    api.answers.save = {
      status: 422,
      body: { code: 'INVALID', error: 'x', fields: { nusuk_reference: reason } },
    };
    await openForm();

    await save();

    expect(await screen.findByRole('link', { name: reason })).toBeInTheDocument();
  });

  it('names the traveller whose passport number is taken, at the card and the field', async () => {
    const sentence = 'Het paspoortnummer NC123452 van Amina Haddad is al gebruikt.';
    const inline = 'Dit paspoortnummer is al gebruikt voor dit seizoen.';
    api.answers.save = {
      status: 409,
      body: {
        code: 'DUPLICATE',
        error: sentence,
        fields: { 'companions.1.passport_number': inline },
      },
    };
    await openForm(withCompanions(2));
    await fillRequired(1);
    await fillRequired(2);

    await save();

    expect(await traveller(2).findByRole('alert')).toHaveTextContent(sentence);
    expect(traveller(2).getByText('Controleer')).toBeInTheDocument();
    expect(traveller(2).getByText(inline)).toBeInTheDocument();
    expect(traveller(2).getByLabelText('Paspoortnummer')).toHaveAttribute('aria-invalid', 'true');
    expect(traveller(1).queryByText('Controleer')).not.toBeInTheDocument();
    expect(traveller(1).getByLabelText('Voornaam (zoals in paspoort)')).toHaveValue('Amina');
  });

  it('reads the registration again when the number of persons was changed meanwhile', async () => {
    api.answers.save = {
      status: 409,
      body: { code: 'PERSON_COUNT_MISMATCH', error: 'Het aantal personen is gewijzigd.' },
    };
    await openForm(withCompanions(1));
    await fillRequired(1);
    api.answers.open = { body: withCompanions(2) };

    await save();

    expect(await screen.findByText('Medereizigers (2)')).toBeInTheDocument();
    expect(api.callsOf('open')).toHaveLength(2);
  });

  it('shows its own sentence when there was no answer', async () => {
    await openForm();
    api.fetch.mockRejectedValueOnce(new TypeError('offline'));

    await save();

    expect(await screen.findByRole('alert')).toHaveTextContent('Opslaan is niet gelukt.');
  });

  it('shows the trip when the registration was converted meanwhile', async () => {
    api.answers.save = { status: 409, body: { code: 'REGISTRATION_CONVERTED', error: 'Al' } };
    await openForm();
    api.answers.open = { body: convertedView() };

    await save();

    expect(
      await screen.findByRole('heading', { name: 'Je bent ingedeeld op Hadj 2027' }),
    ).toBeInTheDocument();
  });

  it('closes the page when the link stopped working meanwhile', async () => {
    api.answers.save = { status: 404, body: { code: 'NOT_FOUND', error: 'weg' } };
    await openForm();

    await save();

    expect(
      await screen.findByRole('heading', { name: 'Deze link werkt niet (meer)' }),
    ).toBeInTheDocument();
  });
});

describe('the room type', () => {
  it('is one for everyone, or one per person', async () => {
    await openForm(withCompanions(1));
    await fillRequired(1);
    await user().selectOptions(screen.getByRole('combobox', { name: 'Kamertype' }), '2-persoons');

    await user().click(screen.getByRole('checkbox', { name: 'Kamertype per persoon' }));

    expect(ownDetails().getByLabelText('Kamertype')).toHaveValue('2-persoons');
    expect(traveller(1).getByLabelText('Kamertype')).toHaveValue('2-persoons');
    await user().selectOptions(traveller(1).getByLabelText('Kamertype'), '4-persoons');
    await save();

    await waitFor(() => expect(api.callsOf('save')).toHaveLength(1));
    expect(api.bodyOf('save')).toMatchObject({
      room_type: null,
      main_applicant: { room_type: '2-persoons' },
      companions: [{ room_type: '4-persoons' }],
    });
  });
});

describe('the travellers', () => {
  // Card #830: step 1 told how many people travel.
  it('have exactly one place for everyone reported in step 1', async () => {
    await openForm(withCompanions(2));

    expect(screen.getByRole('heading', { name: 'Medereizigers (2)' })).toBeInTheDocument();
    expect(traveller(2).getByLabelText('Voornaam (zoals in paspoort)')).toHaveValue('');
    expect(screen.queryByRole('region', { name: 'Medereiziger 3' })).not.toBeInTheDocument();
    const needed = within(screen.getByRole('region', { name: 'Nog nodig' }));
    expect(needed.getByText('Medereiziger 1: alle gegevens')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /toevoegen|verwijderen/i })).toBeNull();
  });

  it('are not asked of someone who travels alone', async () => {
    await openForm(withCompanions(0));

    expect(screen.queryByRole('heading', { name: /Medereizigers/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^Medereiziger/ })).not.toBeInTheDocument();
  });

  it('beyond the reported number are not taken along, after a notice', async () => {
    const companion = (place: number, isOutside: boolean) =>
      packagePerson({
        id: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${place}`,
        sort_order: place,
        is_main_applicant: false,
        first_name: `Reiziger${place}`,
        outside_count: isOutside,
      });
    await openForm(
      detailsView({
        registration: { reported_person_count: 2 },
        persons: [packagePerson(), companion(1, false), companion(2, true)],
      }),
    );

    expect(traveller(1).getByLabelText('Voornaam (zoals in paspoort)')).toHaveValue('Reiziger1');
    expect(screen.queryByRole('region', { name: 'Medereiziger 2' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Je hebt 2 personen doorgegeven; 1 eerdere medereiziger wordt niet meegenomen.',
    );
  });

  it('are adults or children', async () => {
    await openForm(withCompanions(1));

    const options = within(traveller(1).getByLabelText('Volwassene of kind')).getAllByRole(
      'option',
    );

    expect(options.map((option) => option.textContent)).toEqual(['Volwassene', 'Kind']);
  });
});

// Card #772: every traveller has an address of their own or is linked to the main applicant.
describe('the e-mail address of a traveller', () => {
  const REQUIRED = 'Vul een e-mailadres in, of kies ‘geen eigen e-mailadres’.';
  const TAKEN =
    'Dit e-mailadres is al gebruikt, door jezelf of door een andere reiziger. ' +
    'Gebruik voor elke reiziger een eigen e-mailadres.';
  const LINKED_HINT =
    'Deze reiziger wordt dan aan je account gekoppeld: je ziet zijn of haar reis in de app.';
  const CHILD_HINT = 'Zonder e-mailadres wordt het kind aan je account gekoppeld.';

  async function openTraveller() {
    await openForm(withCompanions(1));
    await fillRequired(1);
    write(emailOf(1), '');
  }

  const sentTraveller = async () => {
    await save();
    await waitFor(() => expect(api.callsOf('save')).toHaveLength(1));
    return api.bodyOf('save').companions[0];
  };

  it('is asked of an adult, at the field', async () => {
    await openTraveller();

    await save();

    expect(traveller(1).getByText(REQUIRED)).toBeInTheDocument();
    expect(emailOf(1)).toHaveAttribute('aria-invalid', 'true');
    expect(api.callsOf('save')).toHaveLength(0);
  });

  it('is left out on request, and the field is emptied and closed', async () => {
    await openTraveller();
    write(emailOf(1), 'amina@example.test');

    await user().click(noEmailOf(1));

    expect(noEmailOf(1)).toHaveAccessibleDescription(LINKED_HINT);
    expect(emailOf(1)).toBeDisabled();
    expect(emailOf(1)).toHaveValue('');
    expect(await sentTraveller()).toMatchObject({ email: null });
  });

  it('is optional for a child, who has no choice to make', async () => {
    await openTraveller();
    await user().click(noEmailOf(1));

    await user().selectOptions(traveller(1).getByLabelText('Volwassene of kind'), 'child');

    expect(traveller(1).queryByRole('checkbox')).not.toBeInTheDocument();
    const field = traveller(1).getByLabelText('E-mailadres (optioneel)');
    expect(field).toBeEnabled();
    expect(field).toHaveAccessibleDescription(CHILD_HINT);
    expect(await sentTraveller()).toMatchObject({ person_type: 'child', email: '' });
  });

  it('is asked again when the child turns out to be an adult', async () => {
    await openTraveller();
    await user().click(noEmailOf(1));
    const kind = () => traveller(1).getByLabelText('Volwassene of kind');
    await user().selectOptions(kind(), 'child');
    await user().selectOptions(kind(), 'adult');

    expect(noEmailOf(1)).not.toBeChecked();
    await save();

    expect(traveller(1).getByText(REQUIRED)).toBeInTheDocument();
  });

  it('is not the main applicant’s', async () => {
    await openTraveller();
    write(emailOf(1), 'Yusuf@Example.test');

    await save();

    expect(traveller(1).getByText(TAKEN)).toBeInTheDocument();
    expect(api.callsOf('save')).toHaveLength(0);
  });

  it('is not that of another traveller', async () => {
    await openForm(withCompanions(2));
    await fillRequired(1);
    await fillRequired(2);
    write(emailOf(1), 'amina2@example.test');

    await save();

    expect(traveller(2).getByText(TAKEN)).toBeInTheDocument();
    expect(traveller(1).queryByText(TAKEN)).not.toBeInTheDocument();
    expect(api.callsOf('save')).toHaveLength(0);
  });

  it.each([
    ['the box is ticked', () => user().click(noEmailOf(1))],
    [
      'the traveller becomes a child',
      () => user().selectOptions(traveller(1).getByLabelText('Volwassene of kind'), 'child'),
    ],
    ['an address is typed', () => user().type(emailOf(1), 'a')],
  ])('drops the error of the field once %s', async (_label, change) => {
    await openTraveller();
    await save();
    expect(traveller(1).getByText(REQUIRED)).toBeInTheDocument();

    await change();

    // Gone at the field and in the summary.
    expect(screen.queryByText(REQUIRED)).not.toBeInTheDocument();
    expect(traveller(1).getByLabelText(/^E-mailadres/)).not.toHaveAttribute('aria-invalid');
  });

  it('counts as left out for a stored adult without one once it was saved', async () => {
    const view = detailsView({
      registration: { details_submitted_at: SUBMITTED_AT, reported_person_count: 2 },
      persons: [
        packagePerson(),
        packagePerson({
          id: CHILD_PERSON_ID,
          sort_order: 1,
          is_main_applicant: false,
          email: null,
        }),
      ],
    });
    await openForm(view);

    expect(noEmailOf(1)).toBeChecked();
    expect(emailOf(1)).toBeDisabled();
  });
});

describe('the passport warning', () => {
  const expiring = detailsView({
    registration: { reported_person_count: 2 },
    persons: [
      packagePerson(),
      packagePerson({
        id: CHILD_PERSON_ID,
        sort_order: 1,
        is_main_applicant: false,
        passport_expiry_date: '2027-06-01',
        passport_valid: false,
      }),
    ],
  });

  it('follows the server, and goes once the date is changed', async () => {
    await openForm(expiring);

    expect(traveller(1).getByText(/niet lang genoeg geldig/)).toBeInTheDocument();
    expect(ownDetails().queryByText(/niet lang genoeg geldig/)).not.toBeInTheDocument();

    fireEvent.change(traveller(1).getByLabelText('Paspoort geldig tot'), {
      target: { value: '2030-01-01' },
    });

    expect(traveller(1).queryByText(/niet lang genoeg geldig/)).not.toBeInTheDocument();
  });
});

describe('the files', () => {
  const confirmation = () => screen.getByLabelText('Bevestiging uit Nusuk');
  const pdf = (size = 4) => new File([new Uint8Array(size)], 'b.pdf', { type: 'application/pdf' });

  it('sends the Nusuk confirmation at once and refers to it on save', async () => {
    api.answers.upload = { body: { path: 'main/nusuk_confirmation_1.pdf' } };
    await openForm();

    await user().upload(confirmation(), pdf());

    expect(await screen.findByText('Bevestiging ontvangen')).toBeInTheDocument();
    const form = api.callsOf('upload')[0]![1].body as FormData;
    expect(form.get('kind')).toBe('nusuk_confirmation');
    expect(form.get('person_key')).toBe(packagePerson().id);
    await save();
    await waitFor(() => expect(api.callsOf('save')).toHaveLength(1));
    expect(api.bodyOf('save').nusuk_confirmation_path).toBe('main/nusuk_confirmation_1.pdf');
  });

  it('refuses a file over 4 MB before sending it', async () => {
    await openForm();

    await user().upload(confirmation(), pdf(4 * 1024 * 1024 + 1));

    expect(await screen.findByRole('alert')).toHaveTextContent('groter dan 4 MB');
    expect(api.callsOf('upload')).toHaveLength(0);
  });

  it('shows the server’s reason when an upload is refused', async () => {
    api.answers.upload = { status: 422, body: { code: 'INVALID', error: 'Geen pdf.' } };
    await openForm();

    await user().upload(confirmation(), pdf());

    expect(await screen.findByRole('alert')).toHaveTextContent('Geen pdf.');
    expect(screen.queryByText('Bevestiging ontvangen')).not.toBeInTheDocument();
  });

  it('keeps a traveller’s passport copy and photo under the same key on save', async () => {
    api.answers.upload = { body: { path: 'new/pasfoto_1.png' } };
    await openForm(withCompanions(1));
    await fillRequired(1);

    await user().click(traveller(1).getByRole('button', { name: 'tool-pasfoto' }));

    expect(await traveller(1).findByText(/Toegevoegd/)).toBeInTheDocument();
    const form = api.callsOf('upload')[0]![1].body as FormData;
    expect(form.get('kind')).toBe('pasfoto');
    expect(form.get('person_key')).toMatch(/^[A-Za-z0-9._-]{1,64}$/);
    await save();
    await waitFor(() => expect(api.callsOf('save')).toHaveLength(1));
    expect(api.bodyOf('save').companions[0]).toMatchObject({ photo_path: 'new/pasfoto_1.png' });
  });

  it('speaks about the traveller in that traveller’s tool, and to the reader in the own one', async () => {
    await openForm(withCompanions(1));
    const photo = { name: 'tool-pasfoto' };
    expect(traveller(1).getByRole('button', photo)).toHaveAttribute('data-subject', 'traveller');
    expect(ownDetails().getByRole('button', photo)).toHaveAttribute('data-subject', 'self');
  });

  it('says which documents the organization already has', async () => {
    await openForm(detailsView({ persons: [packagePerson({ has_passport_copy: true })] }));

    expect(ownDetails().getByText(/Al ontvangen/)).toBeInTheDocument();
    expect(ownDetails().getByText(/Toegevoegd/)).toBeInTheDocument();
    expect(ownDetails().getByRole('button', { name: 'tool-pasfoto' })).toBeInTheDocument();
  });
});

describe('the list of what is still needed, in the form', () => {
  const HINT = 'Deze lijst wordt bijgewerkt als je opslaat.';
  const needed = () => within(screen.getByRole('region', { name: 'Nog nodig' }));
  const lines = () =>
    needed()
      .queryAllByRole('listitem')
      .map((item) => item.textContent);
  const stored = (overrides: Parameters<typeof packagePerson>[0] = {}) =>
    detailsView({
      registration: { details_submitted_at: SUBMITTED_AT, reported_person_count: 2 },
      persons: [
        packagePerson(),
        packagePerson({
          id: CHILD_PERSON_ID,
          sort_order: 1,
          is_main_applicant: false,
          first_name: 'Maryam',
          passport_number: 'NC999999',
          email: 'maryam@example.test',
          ...overrides,
        }),
      ],
      missing: [],
    });

  it('calls everything complete only while the form is as saved', async () => {
    await openForm(stored());
    expect(needed().getByText(/Alles is compleet/)).toBeInTheDocument();
    expect(needed().queryByText(HINT)).toBeNull();

    await user().type(emailOf(1), 'x');

    expect(needed().queryByText(/Alles is compleet/)).toBeNull();
    expect(needed().getByText(HINT)).toBeInTheDocument();
    expect(lines()).toEqual([]);

    await user().type(emailOf(1), '{Backspace}');
    expect(needed().getByText(/Alles is compleet/)).toBeInTheDocument();
  });

  it('asks an adult for an address, until one is given or left out', async () => {
    await openForm(stored());
    await user().clear(emailOf(1));
    expect(lines()).toEqual(['Maryam El Amrani: een eigen e-mailadres']);

    await user().click(noEmailOf(1));
    expect(lines()).toEqual([]);
    expect(needed().getByText(HINT)).toBeInTheDocument();

    await user().click(noEmailOf(1));
    await user().type(emailOf(1), 'maryam@');
    expect(lines()).toEqual(['Maryam El Amrani: een eigen e-mailadres']);
  });

  it('asks nothing of a child without an address', async () => {
    await openForm(stored({ person_type: 'child', email: null }));
    expect(needed().getByText(/Alles is compleet/)).toBeInTheDocument();
  });

  it('names what saving asks of a traveller of whom something is known', async () => {
    const view = stored();
    view.registration.reported_person_count = 3;
    await openForm(view);
    expect(lines()).toEqual(['Medereiziger 2: alle gegevens']);

    write(traveller(2).getByLabelText('Paspoort geldig tot'), '2032-01-01');
    expect(lines()).toEqual([
      'Medereiziger 2: voornaam',
      'Medereiziger 2: achternaam',
      'Medereiziger 2: geslacht',
      'Medereiziger 2: paspoortnummer',
      'Medereiziger 2: een eigen e-mailadres',
    ]);
  });

  it('lists what the organization misses too, each detail once', async () => {
    const view = stored({ first_name: null });
    view.missing = [
      { code: 'NUSUK_CONFIRMATION_MISSING' },
      { code: 'PERSON_FIELD_MISSING', person_id: CHILD_PERSON_ID, field: 'first_name' },
    ];
    await openForm(view);
    expect(lines()).toEqual(['De bevestiging uit Nusuk', 'El Amrani: voornaam']);
  });
});
