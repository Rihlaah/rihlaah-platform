import { screen, waitFor, within } from '@testing-library/react';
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
  detailsView,
  fakePackageApi,
  loaded,
  openView,
  renderPackagePage,
  STORAGE_KEY,
} from '../../../stubs/hajj-package-page';

// Card #768: what the personal package page shows in each state of a registration, and what it does
// with the token of the link.

const mocks = vi.hoisted(() => ({ stopSessionRecording: vi.fn(), isActive: vi.fn(() => true) }));

vi.mock('posthog-js', () => ({
  default: { stopSessionRecording: mocks.stopSessionRecording },
}));
vi.mock('@/lib/observability/posthog/posthog-client', () => ({
  isPosthogActive: mocks.isActive,
}));

const BOUGHT = /^Ik heb een pakket gekocht/;
const NONE = /^Ik heb geen pakket \(bij Acme Reizen\) gekocht/;

const SUBMITTED_AT = '2026-12-26T10:00:00+00:00';

let api: ReturnType<typeof fakePackageApi>;

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  api = fakePackageApi();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the token of the link', () => {
  it('leaves the address at once, is kept in this tab and travels in the body only', async () => {
    await renderPackagePage();
    await loaded();

    expect(window.location.search).toBe('');
    expect(window.location.pathname).toBe('/hadj/acme/hadj-2027/pakket');
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBe(PACKAGE_TOKEN);
    expect(api.bodyOf('open')).toEqual({ token: PACKAGE_TOKEN });
    expect(api.fetch.mock.calls[0]?.[0]).not.toContain(PACKAGE_TOKEN);
  });

  // Next takes over `history` in an effect that runs after ours. Without a second call it keeps the
  // old address and writes the token back on its next update (a language switch, for one).
  it('is also removed once the router has taken over the history', async () => {
    await renderPackagePage();
    const replaceState = vi.spyOn(window.history, 'replaceState');

    await waitFor(() =>
      expect(replaceState).toHaveBeenCalledWith(null, '', '/hadj/acme/hadj-2027/pakket'),
    );
    replaceState.mockRestore();
  });

  it('is read back from this tab after a reload', async () => {
    window.sessionStorage.setItem(STORAGE_KEY, PACKAGE_TOKEN);

    await renderPackagePage({ address: '/hadj/acme/hadj-2027/pakket' });

    expect(await screen.findByRole('button', { name: BOUGHT })).toBeInTheDocument();
    expect(api.bodyOf('open')).toEqual({ token: PACKAGE_TOKEN });
  });

  it('is never written into the page', async () => {
    const { container } = await renderPackagePage();
    await loaded();

    expect(container.innerHTML).not.toContain(PACKAGE_TOKEN);
  });
});

describe('a link that does not work', () => {
  it.each([
    ['without a token', () => {}, '/hadj/acme/hadj-2027/pakket'],
    [
      'the server does not know',
      () => {
        api.answers.open = { status: 404, body: { code: 'NOT_FOUND', error: 'weg' } };
      },
      undefined,
    ],
  ])('%s shows how to reach the organization', async (_case, arrange, address) => {
    arrange();

    await renderPackagePage({ address });

    expect(
      await screen.findByRole('heading', { name: 'Deze link werkt niet (meer)' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/meest recente e-mail die u van Acme Reizen/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'info@acme.test' })).toHaveAttribute(
      'href',
      'mailto:info@acme.test',
    );
    expect(screen.getByRole('link', { name: '020 123 45 67' })).toHaveAttribute(
      'href',
      'tel:0201234567',
    );
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe('a page that could not be loaded', () => {
  it('says so and tries again', async () => {
    api.answers.open = { status: 500, body: { code: 'INTERNAL', error: 'Probeer later' } };
    await renderPackagePage();

    expect(await screen.findByText('Probeer later')).toBeInTheDocument();
    api.answers.open = { body: openView() };
    await userEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));

    expect(await screen.findByRole('button', { name: BOUGHT })).toBeInTheDocument();
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBe(PACKAGE_TOKEN);
  });
});

describe('a registration that has been placed on a trip', () => {
  it('shows the trip and its dates, and nothing to change', async () => {
    api.answers.open = { body: convertedView() };

    await renderPackagePage();

    expect(
      await screen.findByRole('heading', { name: 'U bent ingedeeld op Hadj 2027' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/10 mei 2027/)).toBeInTheDocument();
    expect(screen.getByText(/2 juni 2027/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: BOUGHT })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('a new registration', () => {
  it('asks first whether a package was bought', async () => {
    await renderPackagePage();
    await loaded();

    expect(screen.getByRole('button', { name: BOUGHT })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: NONE })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/HAJJ-2027-00984/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Opslaan' })).not.toBeInTheDocument();
  });

  // Card #830: step 1 asks for two things only.
  const persons = () => screen.getByLabelText('Met hoeveel personen reist u, uzelf meegerekend?');
  const report = () => userEvent.click(screen.getByRole('button', { name: 'Doorgeven' }));
  async function openReport() {
    await renderPackagePage();
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: BOUGHT }));
  }

  it('asks a buyer for the package and the number of persons, and for nothing else', async () => {
    await openReport();

    expect(screen.getByRole('radio', { name: /Comfort/ })).not.toBeChecked();
    expect(screen.getByText('In Nusuk: Kidana 12')).toBeInTheDocument();
    const options = within(persons()).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Maak een keuze',
      '1',
      '2',
      '3',
      '4',
    ]);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('requires both answers', async () => {
    await openReport();

    await report();

    const summary = within(screen.getByRole('alert'));
    expect(summary.getByText('Kies het pakket dat u heeft gekocht.')).toBeInTheDocument();
    expect(
      summary.getByText('Vul in met hoeveel personen u reist, uzelf meegerekend.'),
    ).toBeInTheDocument();
    expect(api.callsOf('report')).toHaveLength(0);
  });

  it('reports the package on its own and then asks "now or later"', async () => {
    await openReport();
    await userEvent.click(screen.getByRole('radio', { name: /Comfort/ }));
    await userEvent.selectOptions(persons(), '3');

    await report();

    expect(
      await screen.findByRole('heading', { name: 'Bedankt, uw pakket is doorgegeven' }),
    ).toHaveFocus();
    expect(api.bodyOf('report')).toEqual({
      token: PACKAGE_TOKEN,
      package_id: PACKAGE_ID,
      person_count: 3,
    });
    expect(screen.queryByRole('button', { name: BOUGHT })).not.toBeInTheDocument();
  });

  it('shows why the package was refused', async () => {
    api.answers.report = { status: 409, body: { code: 'PACKAGE_NOT_FOUND', error: 'Weg' } };
    await openReport();
    await userEvent.click(screen.getByRole('radio', { name: /Comfort/ }));
    await userEvent.selectOptions(persons(), '1');

    await report();

    expect(await screen.findByRole('alert')).toHaveTextContent('Weg');
  });

  it('shows the step it is at when step 1 was answered elsewhere', async () => {
    api.answers.report = { status: 409, body: { code: 'PACKAGE_ALREADY_REPORTED', error: 'Al' } };
    await openReport();
    await userEvent.click(screen.getByRole('radio', { name: /Comfort/ }));
    await userEvent.selectOptions(persons(), '1');
    api.answers.open = { body: detailsView() };

    await report();

    expect(await screen.findByRole('button', { name: 'Gegevens indienen' })).toBeInTheDocument();
  });

  it('offers active packages only, and says so when there are none', async () => {
    const [option] = openView().packages;
    api.answers.open = { body: openView({ packages: [{ ...option!, is_active: false }] }) };

    await openReport();

    expect(screen.getByText(/nog geen pakketten om uit te kiezen/)).toBeInTheDocument();
  });

  it('asks to confirm "no package" before reporting it', async () => {
    await renderPackagePage();
    await loaded();

    await userEvent.click(screen.getByRole('button', { name: NONE }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
    expect(api.callsOf('no-package')).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: NONE }));
    await userEvent.click(screen.getByRole('button', { name: 'Ja, ik heb geen pakket' }));

    expect(
      await screen.findByRole('heading', {
        name: 'U heeft doorgegeven dat u geen pakket heeft gekocht',
      }),
    ).toBeInTheDocument();
    expect(api.bodyOf('no-package')).toEqual({ token: PACKAGE_TOKEN });
    expect(screen.getByRole('button', { name: NONE })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: BOUGHT })).toBeEnabled();
  });

  it('keeps the choice open when reporting "no package" fails', async () => {
    api.answers['no-package'] = { status: 500, body: { code: 'INTERNAL', error: 'Niet gelukt' } };
    await renderPackagePage();
    await loaded();

    await userEvent.click(screen.getByRole('button', { name: NONE }));
    await userEvent.click(screen.getByRole('button', { name: 'Ja, ik heb geen pakket' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Niet gelukt');
  });
});

// Card #830: the package is known, the organization did not ask for the details yet.
describe('the question "now or later"', () => {
  async function openQuestion() {
    const registration = { step: 'choice' as const, details_requested_at: null };
    api.answers.open = { body: detailsView({ registration }) };
    await renderPackagePage();
    await loaded();
  }

  it('says after "later" that the organization will ask, and lets the visitor change it', async () => {
    await openQuestion();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Later' }));

    expect(
      screen.getByText('We informeren u zodra we uw gegevens nodig hebben.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Toch nu doorgaan' }));
    expect(screen.getByRole('button', { name: 'Gegevens indienen' })).toBeInTheDocument();
  });

  it('opens the details on the same page after "now", and goes back on cancel', async () => {
    await openQuestion();

    await userEvent.click(screen.getByRole('button', { name: 'Nu doorgaan' }));
    expect(screen.getByRole('button', { name: 'Gegevens indienen' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
    expect(screen.getByRole('button', { name: 'Nu doorgaan' })).toBeInTheDocument();
  });
});

describe('a saved package', () => {
  const saved = () =>
    detailsView({
      registration: {
        details_submitted_at: SUBMITTED_AT,
        room_type: '2-persoons',
        nusuk_reference: 'NSK-1',
      },
      persons: [
        packagePerson(),
        packagePerson({
          id: CHILD_PERSON_ID,
          sort_order: 1,
          is_main_applicant: false,
          first_name: 'Maryam',
          email: 'maryam@example.test',
        }),
      ],
      missing: [
        { code: 'NUSUK_CONFIRMATION_MISSING' },
        { code: 'PERSON_FIELD_MISSING', person_id: CHILD_PERSON_ID, field: 'photo' },
      ],
    });

  it('is summarised with what is still missing, and stays editable', async () => {
    api.answers.open = { body: saved() };
    await renderPackagePage();
    await loaded();

    const summary = screen.getByRole('region', { name: 'Uw doorgegeven gegevens' });
    expect(within(summary).getByText('Comfort')).toBeInTheDocument();
    expect(within(summary).getByText('2-persoonskamer')).toBeInTheDocument();
    expect(within(summary).getByText('NSK-1')).toBeInTheDocument();
    expect(within(summary).getByText(/Maryam El Amrani/)).toBeInTheDocument();
    const missing = screen.getByRole('region', { name: 'Nog nodig' });
    expect(
      within(missing)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['De bevestiging uit Nusuk', 'Maryam El Amrani: pasfoto']);
    expect(screen.queryByRole('button', { name: BOUGHT })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Aanpassen' }));

    expect(screen.getByRole('button', { name: 'Opslaan' })).toBeInTheDocument();
  });

  it('shows per traveller the address, or that they are linked to the account', async () => {
    const companion = { is_main_applicant: false, first_name: 'Maryam' };
    api.answers.open = {
      body: detailsView({
        registration: { details_submitted_at: SUBMITTED_AT },
        persons: [
          packagePerson(),
          packagePerson({ ...companion, id: CHILD_PERSON_ID, sort_order: 1, email: null }),
          packagePerson({
            ...companion,
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            sort_order: 2,
            first_name: 'Idris',
            email: 'idris@example.test',
          }),
        ],
      }),
    };
    await renderPackagePage();
    await loaded();

    const summary = screen.getByRole('region', { name: 'Uw doorgegeven gegevens' });
    const [main, linked, own] = within(summary).getAllByRole('listitem');
    expect(main).toHaveTextContent(/^Yusuf El Amrani$/);
    expect(linked).toHaveTextContent('Gekoppeld aan uw account');
    expect(own).toHaveTextContent('idris@example.test');
  });

  it('asks for an address of their own when a traveller has that of the main applicant', async () => {
    const view = saved();
    const [main, traveller] = view.persons;
    const persons = [main!, { ...traveller!, email: ` ${main!.email!.toUpperCase()}` }];
    api.answers.open = { body: { ...view, persons, missing: [] } };

    await renderPackagePage();
    await loaded();

    // The form refuses to save that address, so the page may not say that all is complete.
    const missing = screen.getByRole('region', { name: 'Nog nodig' });
    expect(within(missing).getByText(/: een eigen e-mailadres$/)).toBeInTheDocument();
    expect(screen.queryByText(/Alles is compleet/)).not.toBeInTheDocument();
  });

  it('says when nothing is missing', async () => {
    api.answers.open = { body: { ...saved(), missing: [] } };

    await renderPackagePage();

    expect(await screen.findByText(/Alles is compleet/)).toBeInTheDocument();
  });
});

describe('details that were kept but not handed in', () => {
  it('says they still have to be handed in when all is filled in', async () => {
    const registration = { customer_updated_at: SUBMITTED_AT };
    api.answers.open = { body: detailsView({ registration }) };

    await renderPackagePage();

    expect(await screen.findByText(/alleen nog in te dienen/)).toBeInTheDocument();
    expect(screen.queryByText(/Alles is compleet/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verder invullen' })).toBeInTheDocument();
  });
});

describe('the voice and language of the page', () => {
  it('says "je" in the Celebrity skin', async () => {
    api.answers.open = { body: convertedView() };

    await renderPackagePage({ isInformal: true });

    expect(
      await screen.findByRole('heading', { name: 'Je bent ingedeeld op Hadj 2027' }),
    ).toBeInTheDocument();
  });

  it.each([
    ['en', /^I bought a package/],
    ['ar', /^اشتريت باقة/],
  ] as const)('is available in %s', async (locale, bought) => {
    await renderPackagePage({ locale });

    await userEvent.click(await screen.findByRole('button', { name: bought }));

    await waitFor(() => expect(screen.getAllByRole('radio').length).toBeGreaterThan(0));
  });
});

describe('privacy', () => {
  it('keeps the whole page out of session replays and stops a running recording', async () => {
    const { container } = await renderPackagePage();
    await loaded();

    expect(container.firstElementChild).toHaveClass('ph-no-capture');
    expect(mocks.stopSessionRecording).toHaveBeenCalled();
  });

  it('does not start anything when no analytics runs', async () => {
    mocks.isActive.mockReturnValue(false);

    await renderPackagePage();
    await loaded();

    expect(mocks.stopSessionRecording).not.toHaveBeenCalled();
  });
});

describe('the Demo Travel skin', () => {
  it('gives the shared form parts the colours of that site', async () => {
    const { container } = await renderPackagePage({ isDemoTravel: true });
    await loaded();

    const frame = container.firstElementChild as HTMLElement;
    expect(frame.tagName).toBe('DIV');
    expect(frame.style.getPropertyValue('--hajj-accent')).not.toBe('');
  });
});
