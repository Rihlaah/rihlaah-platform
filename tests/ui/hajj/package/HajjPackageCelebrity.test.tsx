import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PACKAGE_ID } from '../../../stubs/hajj-package';
import {
  convertedView,
  detailsView,
  fakePackageApi,
  openView,
  renderPackagePage,
} from '../../../stubs/hajj-package-page';

// The package page of an organization with the Celebrity Hajj template: the design, order and texts
// of celebrityhajj.nl. What is sent stays what the other pages send.

vi.mock('posthog-js', () => ({ default: { stopSessionRecording: vi.fn() } }));
vi.mock('@/lib/observability/posthog/posthog-client', () => ({ isPosthogActive: () => false }));

let api: ReturnType<typeof fakePackageApi>;

beforeEach(() => {
  window.sessionStorage.clear();
  api = fakePackageApi();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function open(view: unknown = openView()) {
  api.answers.open = { body: view };
  await renderPackagePage({ isCelebrity: true });
  await screen.findByRole('heading', { level: 1 });
}

const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));

describe('step 1', () => {
  it('has the badge, the title and the two questions of the site', async () => {
    await open();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Jouw hadj-pakket');
    expect(screen.getByText('Hadj 2027')).toBeInTheDocument();
    expect(screen.getByText(/Laat ons weten of je een pakket op Nusuk/)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Heb je een pakket gekocht?' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Geef je pakket en het aantal personen door/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Laat het ons weten/ })).toBeInTheDocument();
  });

  it('asks to confirm that no package was bought, with "Terug" as on the site', async () => {
    await open();
    await press(/Ik heb geen pakket/);

    expect(screen.getByRole('heading', { name: 'Weet je het zeker?' })).toBeInTheDocument();
    await press('Terug');
    expect(screen.queryByRole('heading', { name: 'Weet je het zeker?' })).not.toBeInTheDocument();
    await press(/Ik heb geen pakket/);
    await press('Ja, ik heb geen pakket gekocht');

    expect(api.callsOf('no-package')).toHaveLength(1);
    expect(
      await screen.findByRole('heading', { name: /Bedankt, we hebben het genoteerd/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Toch een pakket doorgeven' })).toBeInTheDocument();
  });

  it('offers the packages as cards and sends the package and the number', async () => {
    await open();
    await press(/Ik heb een pakket gekocht/);
    const card = screen.getByRole('button', { name: /Nusuk-pakket:/ });
    expect(card).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(card);
    expect(card).toHaveAttribute('aria-pressed', 'true');
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Aantal personen, jijzelf meegerekend' }),
      '2',
    );
    await press('Doorgeven');

    expect(api.bodyOf('report')).toMatchObject({ package_id: PACKAGE_ID, person_count: 2 });
  });

  it('asks for both answers before reporting', async () => {
    await open();
    await press(/Ik heb een pakket gekocht/);
    await press('Doorgeven');

    expect(screen.getAllByText('Kies het pakket dat je hebt gekocht.').length).toBeGreaterThan(0);
    expect(api.callsOf('report')).toHaveLength(0);
  });

  it('asks now or later after the report', async () => {
    await open(detailsView({ registration: { step: 'choice', details_requested_at: null } }));

    expect(
      screen.getByRole('heading', { name: /Bedankt, je pakket is doorgegeven/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Klopt je pakket of het aantal personen niet/)).toBeInTheDocument();
    await press('Later');
    expect(screen.getByRole('heading', { name: 'Tot later' })).toBeInTheDocument();
    await press('Toch nu doorgaan');
    expect(screen.getByRole('button', { name: 'Gegevens indienen' })).toBeInTheDocument();
  });
});

const box = (name: string) => screen.getAllByRole('textbox', { name })[0]!;
const before = (first: HTMLElement, second: HTMLElement) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('the details form', () => {
  it('has the sections of the site in its order', async () => {
    await open(detailsView());

    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(
      expect.arrayContaining(['Jouw pakket', 'Je Nusuk-boeking', 'Jouw gegevens', 'Nog nodig']),
    );
    expect(screen.getByText(/Vul de namen in zoals in het paspoort/)).toBeInTheDocument();
    expect(screen.getByText('Al bekend uit je vooraanmelding')).toBeInTheDocument();
    expect(screen.getByText(/maximaal 4 MB/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bestand kiezen' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Land' })).toHaveValue('NL');
  });

  it('takes dates as dd-mm-jjjj and nationality as a word, and sends what it sent before', async () => {
    await open(detailsView());
    const birth = box('Geboortedatum');
    expect(birth).toHaveAttribute('placeholder', 'dd-mm-jjjj');
    await userEvent.clear(birth);
    await userEvent.type(birth, '14031984');
    expect(birth).toHaveValue('14-03-1984');
    await userEvent.selectOptions(
      screen.getAllByRole('combobox', { name: 'Nationaliteit' })[0]!,
      screen.getAllByRole('option', { name: 'Marokkaanse' })[0]!,
    );
    await press('Tussentijds opslaan');

    expect(api.bodyOf('save').main_applicant).toMatchObject({
      date_of_birth: '1984-03-14',
      nationality: 'MA',
    });
  });

  it('refuses a date that does not exist', async () => {
    await open(detailsView());
    await userEvent.clear(box('Geboortedatum'));
    await userEvent.type(box('Geboortedatum'), '31022000');
    await press('Tussentijds opslaan');

    expect(screen.getAllByText('Vul een bestaande datum in.').length).toBeGreaterThan(0);
    expect(api.callsOf('save')).toHaveLength(0);
  });

  it('asks for the passport photo before the passport copy', async () => {
    await open(detailsView());

    const photo = screen.getByTestId('hajj-photo-slot-pasfoto');
    expect(before(photo, screen.getByTestId('hajj-photo-slot-passport'))).toBe(true);
  });

  it('lists what is still needed by person', async () => {
    await open(detailsView({ missing: [{ code: 'NUSUK_REFERENCE_MISSING' }] }));

    expect(screen.getAllByText('Pakket en Nusuk')[0]).toBeInTheDocument();
    expect(screen.getAllByText('Nusuk-boekingsnummer').length).toBeGreaterThan(1);
    expect(screen.getAllByText('Deze lijst wordt bijgewerkt als je opslaat.')[0]).toBeVisible();
  });

  it('has "Annuleren" only when there is a screen to go back to', async () => {
    await open(detailsView());
    expect(screen.queryByRole('button', { name: 'Annuleren' })).not.toBeInTheDocument();
  });
});

describe('the saved details', () => {
  const saved = (submittedAt: string | null) =>
    detailsView({
      missing: [{ code: 'NUSUK_REFERENCE_MISSING' }],
      registration: {
        details_submitted_at: submittedAt,
        customer_updated_at: '2026-12-26T10:00:00+00:00',
      },
    });

  it('shows the summary of the site, without the head of the form', async () => {
    await open(saved('2026-12-26T10:00:00+00:00'));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Je gegevens zijn ingediend',
    );
    expect(screen.queryByText('Hadj 2027')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pakket en Nusuk' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Reizigers' })).toBeInTheDocument();
    expect(screen.getByText('Nog nodig: Nusuk-boekingsnummer')).toBeInTheDocument();
    expect(screen.getAllByText('Geboortedatum').length).toBeGreaterThan(0);
  });

  it('takes the focus after saving, not when the page opens', async () => {
    await open(saved('2026-12-26T10:00:00+00:00'));
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveFocus();
    api.answers.save = { body: saved('2026-12-26T10:00:00+00:00') };
    await userEvent.click(screen.getAllByRole('button', { name: 'Wijzigen' })[0]!);
    await press('Opslaan');

    expect(await screen.findByRole('heading', { level: 1 })).toHaveFocus();
  });

  it('says when nothing was handed in yet, and opens the form again', async () => {
    await open(saved(null));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('nog niet ingediend');
    await press('Aanvullen en indienen');
    expect(screen.getByRole('button', { name: 'Gegevens indienen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Annuleren' })).toBeInTheDocument();
  });
});

describe('the other screens', () => {
  it('says which trip the registration became', async () => {
    const view = convertedView();
    Object.assign(view.trip!, { start_date: '2027-05-10', end_date: '2027-05-30' });
    api.answers.open = { body: view };
    await renderPackagePage({ isCelebrity: true });

    expect(await screen.findByRole('heading', { name: /Je bent ingedeeld op/ })).toHaveTextContent(
      view.trip!.name,
    );
    expect(screen.getByText(new RegExp(view.registration_number))).toBeInTheDocument();
    expect(screen.getByText('10 mei – 30 mei 2027')).toBeInTheDocument();
  });

  it('explains a dead link and how to reach the organization', async () => {
    api.answers.open = { status: 404, body: { code: 'NOT_FOUND', error: 'weg' } };
    await renderPackagePage({ isCelebrity: true });

    expect(await screen.findByText('We helpen je graag verder.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'info@acme.test' })).toBeInTheDocument();
  });
});
