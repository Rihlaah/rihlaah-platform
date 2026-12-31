import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { storageKeyFor } from '@/lib/services/hajj/guide-state';
import { DemoTravelHajjPage } from '@/components/hajj/demo-travel/DemoTravelHajjPage';

import {
  DEMO_ORG_SLUG,
  DEMO_SEASON_SLUG,
  demoTravelPageData,
} from '../../../stubs/hajj-demo-travel-page';

import type {
  HajjPageData,
  HajjResult,
  HajjTransport,
} from '@/lib/services/hajj-demo-travel/hajj-page-types';
import type {
  PotentialRequest,
  PotentialSave,
} from '@/lib/services/hajj-potential-capture/potential-sender';

// Card #860: the Demo Travel form saves what the visitor types, when its transport can.

vi.mock('@/hooks/hajj-photo/useDevicePhotos', () => ({
  useDevicePhotos: () => ({
    photos: {},
    isLoaded: true,
    isPersistent: true,
    save: vi.fn(),
    removePerson: vi.fn(),
    clear: vi.fn(),
  }),
}));
vi.mock('@/lib/hajj-photo/device-photo-store', () => ({
  saveDevicePhoto: vi.fn(),
  clearDevicePhotos: vi.fn(),
}));
vi.mock('@/components/hajj/demo-travel/PhotoSlot', () => ({
  PhotoSlot: (props: { kind: string; onUse: (file: File) => void }) => (
    <button type="button" onClick={() => props.onUse(new File(['x'], props.kind))}>
      {`Gebruik ${props.kind}`}
    </button>
  ),
}));

const savePotential = vi.fn(async (_request: PotentialRequest) => ({ status: 204 }));
const beaconPotential = vi.fn<(request: PotentialRequest) => void>();
const submit =
  vi.fn<
    (payload: Record<string, unknown>) => Promise<HajjResult<{ registrationNumber: string }>>
  >();

const transport: HajjTransport = {
  upload: vi.fn(async (kind: string) => ({ ok: true as const, path: `draft/${kind}` })),
  submit,
  sendDeviceLink: vi.fn(),
  followPrices: vi.fn(),
};

const requests = () => savePotential.mock.calls.map(([request]) => request);
const saves = () => requests().filter((request): request is PotentialSave => 'fields' in request);
const pass = (milliseconds = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

async function renderPage(data: Partial<HajjPageData> = {}, own: Partial<HajjTransport> = {}) {
  const saving = { savePotential, beaconPotential };
  const page = { ...transport, ...saving, ...own };
  const view = render(<DemoTravelHajjPage data={demoTravelPageData(data)} transport={page} />);
  await pass();
  const start = screen.queryByRole('button', { name: /Ik begin net/ });
  if (start) {
    fireEvent.click(start);
    await pass();
  }
  return view;
}

function fillDetails() {
  type('Voornaam', 'Maryam');
  type('Achternaam', 'Bakker');
  fireEvent.click(screen.getByRole('radio', { name: 'Vrouw' }));
  type('E-mailadres', 'maryam@example.test');
  type('Telefoonnummer', '0612345678');
  type('Paspoortnummer', 'NX0011235');
}

async function fillAndSend() {
  fillDetails();
  press('Naar je foto’s');
  press('Naar controle');
  fireEvent.click(screen.getByRole('checkbox', { name: /toestemming/ }));
  await pass();
  press('Aanmelding versturen');
  await pass(2000);
}

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  savePotential.mockClear();
  beaconPotential.mockClear();
  submit.mockReset().mockResolvedValue({ ok: true, registrationNumber: 'HAJJ-2027-00002' });
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});
afterEach(() => vi.useRealTimers());

describe('the potential of the Demo Travel form', () => {
  it('saves a first name only, as one entry, also after a reload', async () => {
    const view = await renderPage();
    expect(screen.queryByText(/alleen op dit apparaat/)).not.toBeInTheDocument();
    type('Voornaam', 'Ana');
    type('Voornaam', 'Anass');
    await pass(800);
    expect(saves().map(({ fields }) => fields.first_name)).toEqual(['Anass']);
    view.unmount();

    await renderPage();
    await pass(2000);
    expect(savePotential).toHaveBeenCalledOnce();
    type('Achternaam', 'T');
    fireEvent.blur(screen.getByLabelText('Achternaam'));
    await pass();
    expect(saves()[1]!.fields).toMatchObject({ first_name: 'Anass', last_name: 'T' });
    expect(saves()[1]!.token).toBe(saves()[0]!.token);
  });

  it('hands the last letters to a beacon when the page closes', async () => {
    await renderPage();
    type('Voornaam', 'Anass');
    act(() => void window.dispatchEvent(new Event('pagehide')));
    expect(beaconPotential).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ fields: expect.objectContaining({ first_name: 'Anass' }) }),
    );
  });

  it('saves a photo at once', async () => {
    await renderPage();
    fillDetails();
    press('Naar je foto’s');
    await pass();
    press('Foto’s nu klaarmaken');
    press('Gebruik pasfoto');
    await pass();
    expect(saves().at(-1)).toMatchObject({ photo_path: 'draft/pasfoto' });
  });

  it.each([
    ['a preview', { isPreview: true }, {}],
    ['a transport that cannot save', {}, { savePotential: undefined }],
  ])('saves nothing in %s', async (_label, data, own) => {
    await renderPage(data, own);
    type('Voornaam', 'Anass');
    await pass(2000);
    expect(savePotential).not.toHaveBeenCalled();
  });

  it('saves nothing when the honeypot is filled', async () => {
    await renderPage();
    const website = document.querySelector<HTMLInputElement>('input[name="website"]')!;
    fireEvent.input(website, { target: { value: 'https://spam.test' } });
    type('Voornaam', 'bot');
    await pass(2000);
    expect(savePotential).not.toHaveBeenCalled();
  });

  it('erases the entry with "Gegevens wissen"', async () => {
    await renderPage();
    type('Voornaam', 'Anass');
    await pass(800);
    press('Gegevens wissen');
    press('Gegevens wissen');
    await pass(2000);
    expect(requests()).toHaveLength(2);
    expect(requests()[1]).toEqual({ token: saves()[0]!.token, erase: true });
  });

  it('names the entry in the registration and gives "Nog iemand aanmelden" a new one', async () => {
    const registered = { current: 'e-wallet', done: { aanmelden: true }, checks: {} };
    window.localStorage.setItem(
      storageKeyFor(DEMO_ORG_SLUG, DEMO_SEASON_SLUG),
      JSON.stringify({ ...registered, registrationNumber: 'HAJJ-2027-00001', companionCount: 0 }),
    );
    await renderPage();
    const openAnother = () =>
      fireEvent.click(screen.getAllByRole('button', { name: 'Nog iemand aanmelden' })[0]!);
    openAnother();
    await fillAndSend();
    const { token } = saves()[0]!;
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ potential_token: token }));
    const count = requests().length;

    openAnother();
    type('Voornaam', 'Ali');
    await pass(800);
    expect(requests()).toHaveLength(count + 1);
    expect(saves().at(-1)!.token).not.toBe(token);
  });

  it('goes on with the same entry when the registration is refused', async () => {
    submit.mockResolvedValue({ ok: false, code: 'DUPLICATE', message: 'Bekend' });
    await renderPage();
    await fillAndSend();
    type('Voornaam', 'Mariam');
    await pass(800);
    expect(saves().at(-1)).toMatchObject({
      token: saves()[0]!.token,
      fields: { first_name: 'Mariam' },
    });
  });
});
