import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { storageKeyFor } from '@/lib/services/hajj/guide-state';
import { DemoTravelHajjPage } from '@/components/hajj/demo-travel/DemoTravelHajjPage';

import {
  DEMO_ORG_SLUG,
  DEMO_SEASON_SLUG,
  demoTravelPageData,
} from '../../../stubs/hajj-demo-travel-page';

import type { HajjPageData, HajjTransport } from '@/lib/services/hajj-demo-travel/hajj-page-types';

// "Nog iemand aanmelden" on the Demo Travel Hajj page: a second registration from one device.

const FIRST = 'HAJJ-2027-00001';
const SECOND = 'HAJJ-2027-00002';
const STORAGE_KEY = storageKeyFor(DEMO_ORG_SLUG, DEMO_SEASON_SLUG);
const ANOTHER = 'Nog iemand aanmelden';
const BACK = 'Terug naar mijn aanmelding';

const devicePhotos = vi.hoisted(() => ({
  photos: {} as Record<number, Record<string, File>>,
  save: vi.fn(),
  clear: vi.fn(),
}));
vi.mock('@/hooks/hajj-photo/useDevicePhotos', () => ({
  useDevicePhotos: () => ({
    photos: devicePhotos.photos,
    isLoaded: true,
    isPersistent: true,
    save: vi.fn(),
    removePerson: vi.fn(),
    clear: vi.fn(),
  }),
}));
vi.mock('@/lib/hajj-photo/device-photo-store', () => ({
  saveDevicePhoto: devicePhotos.save,
  clearDevicePhotos: devicePhotos.clear,
}));
vi.mock('@/components/hajj/demo-travel/PhotoSlot', () => ({
  PhotoSlot: (props: { kind: string; file: File | null; onUse: (file: File) => void }) => (
    <div data-testid={`slot-${props.kind}`}>
      <span>{props.file?.name ?? 'geen foto'}</span>
      <button type="button" onClick={() => props.onUse(new File(['x'], `tweede-${props.kind}`))}>
        {`Gebruik ${props.kind}`}
      </button>
    </div>
  ),
}));

function storeRegistration(extra: object = {}) {
  const progress = {
    current: 'e-wallet',
    done: { aanmelden: true },
    checks: {},
    registrationNumber: FIRST,
    companionCount: 0,
    returnStepKey: null,
    ...extra,
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

function transportOf(registrationNumber = SECOND) {
  return {
    upload: vi.fn(async (kind: string) => ({ ok: true as const, path: `draft-2/${kind}` })),
    submit: vi.fn(async () => ({ ok: true as const, registrationNumber })),
    sendDeviceLink: vi.fn(),
    followPrices: vi.fn(),
    track: vi.fn(),
  } satisfies HajjTransport;
}

function renderPage(data: Partial<HajjPageData> = {}, transport = transportOf()) {
  render(<DemoTravelHajjPage data={demoTravelPageData(data)} transport={transport} />);
  return transport;
}

const heroCard = () => within(document.querySelector<HTMLElement>('[data-hero-card]')!);
const stored = () => JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
const openAnother = () => userEvent.click(heroCard().getByRole('button', { name: ANOTHER }));

async function fillDetails(firstName: string, email: string) {
  const user = userEvent.setup({ delay: null });
  await user.type(screen.getByLabelText('Voornaam'), firstName);
  await user.type(screen.getByLabelText('Achternaam'), 'Bakker');
  await user.click(screen.getByRole('radio', { name: 'Vrouw' }));
  await user.type(screen.getByLabelText('E-mailadres'), email);
  await user.type(screen.getByLabelText('Telefoonnummer'), '0612345678');
  await user.type(screen.getByLabelText('Paspoortnummer'), 'NX0011235');
}

async function sendRest(photo?: 'pasfoto') {
  const user = userEvent.setup({ delay: null });
  await user.click(screen.getByRole('button', { name: 'Naar uw foto’s' }));
  if (photo) {
    await user.click(heroCard().getByRole('button', { name: `Gebruik ${photo}` }));
  }
  await user.click(screen.getByRole('button', { name: 'Naar controle' }));
  await user.click(screen.getByRole('checkbox', { name: /toestemming/ }));
  await user.click(screen.getByRole('button', { name: 'Aanmelding versturen' }));
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  devicePhotos.photos = {};
  devicePhotos.save.mockClear();
  devicePhotos.clear.mockClear();
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});

describe('Demo Travel: register somebody else', () => {
  it('offers it under the confirmation, only while the registration is open', () => {
    storeRegistration();
    const { unmount } = render(
      <DemoTravelHajjPage data={demoTravelPageData()} transport={transportOf()} />,
    );
    expect(heroCard().getByText(FIRST)).toBeInTheDocument();
    expect(heroCard().getByRole('button', { name: ANOTHER })).toBeInTheDocument();
    unmount();

    renderPage({ state: 'closed' });
    expect(heroCard().getByText(FIRST)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: ANOTHER })).not.toBeInTheDocument();
  });

  it('offers it at step 1 of the route as well', async () => {
    storeRegistration({ current: 'aanmelden' });
    renderPage();
    const step = within(document.querySelector<HTMLElement>('.h-reg')!);
    await userEvent.click(step.getByRole('button', { name: ANOTHER }));
    expect(screen.getByLabelText('Voornaam')).toBeInTheDocument();
  });

  it('opens an empty form with the focus on its title', async () => {
    devicePhotos.photos = { 0: { pasfoto: new File(['x'], 'eerste-pasfoto') } };
    storeRegistration();
    renderPage();
    await openAnother();

    expect(screen.getByRole('heading', { level: 2, name: ANOTHER })).toHaveFocus();
    for (const field of screen.getAllByRole('textbox')) {
      expect(field).toHaveValue('');
    }
    await fillDetails('Maryam', 'maryam@example.test');
    await userEvent.click(screen.getByRole('button', { name: 'Naar uw foto’s' }));
    expect(heroCard().getByTestId('slot-pasfoto')).toHaveTextContent('geen foto');
    expect(screen.queryByRole('button', { name: /al aangemeld/ })).not.toBeInTheDocument();
  });

  it('goes back to the confirmation and keeps the stored registration', async () => {
    storeRegistration();
    renderPage();
    const before = stored();
    await openAnother();
    await userEvent.click(screen.getByRole('button', { name: BACK }));

    expect(heroCard().getByText(FIRST)).toBeInTheDocument();
    expect(document.querySelector('[data-hero-card] .h-ok')).toHaveFocus();
    expect(stored()).toEqual(before);
  });

  it('shows the new number with the earlier one, and stays at the open step', async () => {
    storeRegistration();
    const transport = renderPage();
    await openAnother();
    await fillDetails('Maryam', 'maryam@example.test');
    await sendRest('pasfoto');

    await waitFor(() => expect(heroCard().getByText(SECOND)).toBeInTheDocument());
    expect(heroCard().getByText(`Eerder aangemeld: ${FIRST}`)).toBeInTheDocument();
    expect(document.querySelector('[data-hero-card] .h-ok')).toHaveFocus();
    expect(stored()).toMatchObject({
      current: 'e-wallet',
      registrationNumber: SECOND,
      earlierRegistrationNumbers: [FIRST],
      companionCount: 1,
    });
    expect(transport.submit).toHaveBeenCalledWith(
      expect.objectContaining({ first_name: 'Maryam', photo_path: 'draft-2/pasfoto' }),
    );
    expect(transport.track.mock.calls.map(([type]) => type)).toContain('registration_sent');
  });

  it('leaves the photos of the first person on this device alone', async () => {
    storeRegistration();
    renderPage();
    await openAnother();
    await fillDetails('Maryam', 'maryam@example.test');
    await userEvent.click(screen.getByRole('button', { name: 'Naar uw foto’s' }));
    await userEvent.click(heroCard().getByRole('button', { name: 'Gebruik pasfoto' }));
    await waitFor(() =>
      expect(heroCard().getByTestId('slot-pasfoto')).toHaveTextContent('tweede-pasfoto'),
    );
    expect(devicePhotos.save).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Gegevens wissen' }));
    await userEvent.click(screen.getByRole('button', { name: 'Gegevens wissen' }));
    expect(devicePhotos.clear).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Voornaam')).toHaveValue('');
    expect(heroCard().getByTestId('slot-pasfoto')).toHaveTextContent('geen foto');
  });

  it('a third registration starts empty again', async () => {
    storeRegistration({ registrationNumber: SECOND, earlierRegistrationNumbers: [FIRST] });
    renderPage({}, transportOf('HAJJ-2027-00003'));
    await openAnother();
    await fillDetails('Maryam', 'maryam@example.test');
    await sendRest();
    await waitFor(() =>
      expect(heroCard().getByText(`Eerder aangemeld: ${FIRST}, ${SECOND}`)).toBeInTheDocument(),
    );
    await openAnother();
    expect(screen.getByLabelText('Voornaam')).toHaveValue('');
    expect(screen.getByLabelText('E-mailadres')).toHaveValue('');
  });
});
