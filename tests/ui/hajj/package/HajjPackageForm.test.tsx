import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CHILD_PERSON_ID,
  PACKAGE_ID,
  PACKAGE_TOKEN,
  packagePerson,
} from '../../../stubs/hajj-package';
import {
  convertedView,
  fakePackageApi,
  loaded,
  openView,
  renderPackagePage,
} from '../../../stubs/hajj-package-page';

// Card #768: the form of the personal package page.

vi.mock('posthog-js', () => ({ default: { stopSessionRecording: vi.fn() } }));
vi.mock('@/lib/observability/posthog/posthog-client', () => ({ isPosthogActive: () => false }));
// The photo tool has its own tests; here it hands over a finished file.
vi.mock('@/components/hajj/photo-tool/HajjPhotoTool', () => ({
  default: ({ kind, onReady }: { kind: string; onReady: (file: File) => unknown }) => (
    <button type="button" onClick={() => onReady(new File(['x'], 'x', { type: 'image/png' }))}>
      {`tool-${kind}`}
    </button>
  ),
}));

const user = () => userEvent.setup();
let api: ReturnType<typeof fakePackageApi>;

beforeEach(() => {
  window.sessionStorage.clear();
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
  api = fakePackageApi();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function openForm(view = openView()) {
  api.answers.open = { body: view };
  await renderPackagePage();
  await loaded();
  await user().click(screen.getByRole('button', { name: /^Ik heb een pakket gekocht/ }));
}

const traveller = (number: number) =>
  within(screen.getByRole('region', { name: `Medereiziger ${number}` }));
const ownDetails = () => within(screen.getByRole('region', { name: 'Uw gegevens' }));
const save = () => user().click(screen.getByRole('button', { name: 'Opslaan' }));

async function addTraveller() {
  await user().click(screen.getByRole('button', { name: 'Medereiziger toevoegen' }));
}

async function fillRequired(number: number) {
  await user().type(traveller(number).getByLabelText('Voornaam (zoals in paspoort)'), 'Amina');
  await user().type(traveller(number).getByLabelText('Achternaam (zoals in paspoort)'), 'Haddad');
  await user().click(traveller(number).getByRole('radio', { name: 'Vrouw' }));
  await user().type(traveller(number).getByLabelText('Paspoortnummer'), 'nc 123456');
}

describe('the package choice', () => {
  it('names each package and its name in Nusuk', async () => {
    await openForm();

    expect(screen.getByRole('radio', { name: /Comfort/ })).not.toBeChecked();
    expect(screen.getByText('In Nusuk: Kidana 12')).toBeInTheDocument();
  });

  it('shows what the organization already knows as plain text', async () => {
    await openForm();

    expect(ownDetails().getByText('Yusuf El Amrani')).toBeInTheDocument();
    expect(ownDetails().getByText('yusuf@example.test')).toBeInTheDocument();
    expect(ownDetails().getByText('NX123456')).toBeInTheDocument();
    expect(ownDetails().queryByRole('textbox', { name: 'Paspoortnummer' })).not.toBeInTheDocument();
  });

  it('tells the visitor when there is nothing to choose from', async () => {
    await openForm(openView({ packages: [] }));

    expect(screen.getByText(/nog geen pakketten om uit te kiezen/)).toBeInTheDocument();
  });

  it('refuses to save without a package, and sends nothing', async () => {
    await openForm();

    await save();

    expect(screen.getAllByText('Kies het pakket dat u heeft gekocht.').length).toBeGreaterThan(0);
    expect(api.callsOf('save')).toHaveLength(0);
  });
});

describe('saving', () => {
  it('sends the whole form and shows the summary', async () => {
    api.answers.save = {
      body: openView({ registration: { status: 'package_bought', package_id: PACKAGE_ID } }),
    };
    await openForm();

    await user().click(screen.getByRole('radio', { name: /Comfort/ }));
    await user().type(screen.getByLabelText('Nusuk-boekingsnummer'), 'NSK-77');
    fireEvent.change(ownDetails().getByLabelText('Geboortedatum'), {
      target: { value: '1980-02-03' },
    });
    await user().selectOptions(ownDetails().getByLabelText('Nationaliteit'), 'NL');
    await user().type(screen.getByLabelText('Straat'), 'Kerkstraat');
    await user().type(screen.getByLabelText('Naam noodcontact'), 'Salma');
    await save();

    // The long form is gone: the confirmation takes the focus, which also scrolls it into view.
    expect(await screen.findByText('Uw gegevens zijn opgeslagen.')).toHaveFocus();
    expect(api.bodyOf('save')).toMatchObject({
      token: PACKAGE_TOKEN,
      package_id: PACKAGE_ID,
      room_type: null,
      nusuk_reference: 'NSK-77',
      main_applicant: { date_of_birth: '1980-02-03', nationality: 'NL' },
      address: { street: 'Kerkstraat', country_code: 'NL' },
      emergency: { name: 'Salma' },
      companions: [],
    });
    expect(screen.getByRole('button', { name: 'Aanpassen' })).toBeInTheDocument();
  });

  it('asks for the required fields of a traveller, and accepts them once filled', async () => {
    await openForm();
    await user().click(screen.getByRole('radio', { name: /Comfort/ }));
    await addTraveller();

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
    await openForm();
    await user().click(screen.getByRole('radio', { name: /Comfort/ }));
    await addTraveller();
    expect(traveller(1).getByLabelText('E-mailadres (optioneel)')).toHaveValue('');
    expect(traveller(1).getByLabelText('Telefoonnummer (optioneel)')).toHaveValue('');

    await fillRequired(1);
    await save();

    await waitFor(() => expect(api.callsOf('save')).toHaveLength(1));
    expect(api.bodyOf('save').companions[0]).toMatchObject({ email: '', phone: '' });
  });

  it('shows the server’s reason when it refuses', async () => {
    api.answers.save = {
      status: 409,
      body: { code: 'DUPLICATE', error: 'Dit paspoortnummer is al gebruikt.' },
    };
    await openForm();
    await user().click(screen.getByRole('radio', { name: /Comfort/ }));

    await save();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Dit paspoortnummer is al gebruikt.',
    );
    expect(screen.getByRole('button', { name: 'Opslaan' })).toBeEnabled();
  });

  it('shows its own sentence when there was no answer', async () => {
    await openForm();
    await user().click(screen.getByRole('radio', { name: /Comfort/ }));
    api.fetch.mockRejectedValueOnce(new TypeError('offline'));

    await save();

    expect(await screen.findByRole('alert')).toHaveTextContent('Opslaan is niet gelukt.');
  });

  it('shows the trip when the registration was converted meanwhile', async () => {
    api.answers.save = { status: 409, body: { code: 'REGISTRATION_CONVERTED', error: 'Al' } };
    await openForm();
    await user().click(screen.getByRole('radio', { name: /Comfort/ }));
    api.answers.open = { body: convertedView() };

    await save();

    expect(
      await screen.findByRole('heading', { name: 'U bent ingedeeld op Hadj 2027' }),
    ).toBeInTheDocument();
  });

  it('closes the page when the link stopped working meanwhile', async () => {
    api.answers.save = { status: 404, body: { code: 'NOT_FOUND', error: 'weg' } };
    await openForm();
    await user().click(screen.getByRole('radio', { name: /Comfort/ }));

    await save();

    expect(
      await screen.findByRole('heading', { name: 'Deze link werkt niet (meer)' }),
    ).toBeInTheDocument();
  });
});

describe('the room type', () => {
  it('is one for everyone, or one per person', async () => {
    await openForm();
    await user().click(screen.getByRole('radio', { name: /Comfort/ }));
    await addTraveller();
    await fillRequired(1);
    await user().selectOptions(screen.getByLabelText('Kamertype'), '2-persoons');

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
  it('can be added up to the season’s maximum and removed again', async () => {
    await openForm(openView({ registration: { max_persons: 3 } }));

    await addTraveller();
    await addTraveller();

    expect(screen.getByRole('button', { name: 'Medereiziger toevoegen' })).toBeDisabled();
    expect(screen.getByText('U heeft het maximale aantal personen bereikt.')).toBeInTheDocument();
    await user().type(traveller(2).getByLabelText('Voornaam (zoals in paspoort)'), 'Idris');

    await user().click(screen.getByRole('button', { name: 'Medereiziger 1 verwijderen' }));

    expect(traveller(1).getByLabelText('Voornaam (zoals in paspoort)')).toHaveValue('Idris');
    expect(screen.queryByRole('region', { name: 'Medereiziger 2' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Medereiziger toevoegen' })).toBeEnabled();
  });

  it('are adults or children', async () => {
    await openForm();
    await addTraveller();

    const options = within(traveller(1).getByLabelText('Volwassene of kind')).getAllByRole(
      'option',
    );

    expect(options.map((option) => option.textContent)).toEqual(['Volwassene', 'Kind']);
  });
});

describe('the passport warning', () => {
  const expiring = openView({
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
    await user().click(screen.getByRole('radio', { name: /Comfort/ }));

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
    await openForm();
    await user().click(screen.getByRole('radio', { name: /Comfort/ }));
    await addTraveller();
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

  it('says which documents the organization already has', async () => {
    await openForm(openView({ persons: [packagePerson({ has_passport_copy: true })] }));

    expect(ownDetails().getByText(/Al ontvangen/)).toBeInTheDocument();
    expect(ownDetails().getByText(/Toegevoegd/)).toBeInTheDocument();
    expect(ownDetails().getByRole('button', { name: 'tool-pasfoto' })).toBeInTheDocument();
  });
});
