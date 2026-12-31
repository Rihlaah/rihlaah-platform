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

  it('asks to confirm that no package was bought, and keeps "Annuleren"', async () => {
    await open();
    await press(/Ik heb geen pakket/);

    expect(screen.getByRole('heading', { name: 'Weet je het zeker?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Annuleren' })).toBeInTheDocument();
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

describe('the other screens', () => {
  it('says which trip the registration became', async () => {
    const view = convertedView();
    api.answers.open = { body: view };
    await renderPackagePage({ isCelebrity: true });

    expect(await screen.findByRole('heading', { name: /Je bent ingedeeld op/ })).toHaveTextContent(
      view.trip!.name,
    );
    expect(screen.getByText(new RegExp(view.registration_number))).toBeInTheDocument();
  });

  it('explains a dead link and how to reach the organization', async () => {
    api.answers.open = { status: 404, body: { code: 'NOT_FOUND', error: 'weg' } };
    await renderPackagePage({ isCelebrity: true });

    expect(await screen.findByText('We helpen je graag verder.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'info@acme.test' })).toBeInTheDocument();
  });
});
