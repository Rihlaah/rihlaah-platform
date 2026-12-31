import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { hajjRegistrationStorageKey } from '@/lib/services/hajj-registration-form/registration-form-state';
import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import HajjRegistrationForm from '@/components/hajj/registration/HajjRegistrationForm';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { PhotoSlotProps } from '@/components/hajj/device-photos/PhotoSlot';
import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';

// Card #860: the default and Celebrity form saves what the visitor types before sending it.

vi.mock('@/hooks/hajj-photo/useDevicePhotos', () => ({
  useDevicePhotos: () => ({ photos: {}, isLoaded: true, isPersistent: true, save: vi.fn() }),
}));
vi.mock('@/lib/hajj-photo/device-photo-store', () => ({ clearDevicePhotos: vi.fn() }));
vi.mock('@/components/hajj/device-photos/PhotoSlot', () => ({
  PHOTO_SLOT_BOX: '',
  EMBEDDED_SLOT_BOX: '',
  default: (props: PhotoSlotProps) => (
    <button type="button" onClick={() => void props.onUse(new File(['x'], 'p.png'))}>
      use {props.kind}
    </button>
  ),
}));

const CONFIG: HajjRegistrationFormConfig = {
  orgSlug: 'test-org',
  seasonSlug: '2027',
  organizationName: 'Testreizen',
  organizationEmail: null,
  organizationPhone: null,
  whatsappNumber: null,
  maxPersons: 4,
  privacyUrl: 'https://example.test/privacy',
  passportCopyRequirement: 'hidden',
  photoRequirement: 'optional',
  isOpen: true,
  isPreview: false,
  customQuestions: [],
  features: NO_HAJJ_FEATURES,
};
const BASE = '/api/public/hajj/test-org/2027';
const DRAFT = { draft_id: 'd1', draft_token: 'b2'.repeat(24) };
const PHOTO = 'drafts/hajj/d1/0/pasfoto_1.png';
const SUBMIT = 'Aanmelding versturen';

let registration: () => Response;
const fetchMock = vi.fn(async (url: string, _init?: RequestInit): Promise<Response> => {
  switch (url.slice(BASE.length)) {
    case '/drafts':
      return Response.json(DRAFT);
    case '/drafts/d1/upload':
      return Response.json({ path: PHOTO });
    case '/registrations':
      return registration();
    default:
      return new Response(null, { status: 204 });
  }
});

const bodiesOf = (path: string) =>
  fetchMock.mock.calls
    .filter(([url]) => url === `${BASE}${path}`)
    .map(([, init]) => JSON.parse(String(init?.body)));
const potentials = () => bodiesOf('/potentials');
const pass = (milliseconds = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

async function renderForm(config: Partial<HajjRegistrationFormConfig> = {}) {
  const wrapper = await intlWrapper('nl');
  const view = render(
    <HajjRegistrationForm config={{ ...CONFIG, ...config }} onRegistered={vi.fn()} />,
    { wrapper },
  );
  await pass();
  return view;
}

async function fillAndSend() {
  type('Voornaam', 'Aisha');
  type('Achternaam', 'Bakker');
  fireEvent.click(screen.getByRole('radio', { name: 'Man' }));
  type('E-mailadres', 'aisha@example.test');
  type('Telefoonnummer', '0612345678');
  type('Paspoortnummer', 'NX0011234');
  fireEvent.click(screen.getByRole('checkbox'));
  await pass();
  type('Voornaam', 'Aïsha');
  fireEvent.click(screen.getByRole('button', { name: SUBMIT }));
  await pass(2000);
}

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  fetchMock.mockClear();
  registration = () => Response.json({ registration_number: 'HAJJ-1' }, { status: 201 });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the potential of the registration form', () => {
  it('saves a first name only, and the same entry again after leaving the field', async () => {
    await renderForm();
    expect(screen.queryByText(/alleen op dit apparaat/)).not.toBeInTheDocument();
    type('Voornaam', 'Ana');
    type('Voornaam', 'Anass');
    await pass(800);
    type('Achternaam', 'T');
    fireEvent.blur(screen.getByLabelText('Achternaam'));
    await pass();

    const [first, second] = potentials();
    expect(potentials()).toHaveLength(2);
    expect(first.fields).toMatchObject({ first_name: 'Anass' });
    expect(second.fields).toMatchObject({ first_name: 'Anass', last_name: 'T' });
    expect(second.token).toBe(first.token);
  });

  it('sends nothing for a restored form until the visitor changes it', async () => {
    const first = await renderForm();
    type('Voornaam', 'Anass');
    first.unmount();
    await pass();
    expect(window.localStorage.getItem(hajjRegistrationStorageKey('test-org', '2027'))).toContain(
      'Anass',
    );
    fetchMock.mockClear();

    await renderForm();
    await pass(2000);
    expect(potentials()).toHaveLength(0);
    type('Achternaam', 'T');
    await pass(800);
    expect(potentials()[0].fields).toMatchObject({ first_name: 'Anass', last_name: 'T' });
  });

  it.each([
    ['a preview', { isPreview: true }],
    ['a closed registration', { isOpen: false }],
  ])('saves nothing in %s', async (_label, config) => {
    await renderForm(config);
    type('Voornaam', 'Anass');
    await pass(2000);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('saves nothing when the honeypot is filled', async () => {
    await renderForm();
    type('Website', 'https://spam.test');
    type('Voornaam', 'bot');
    await pass(2000);
    expect(potentials()).toHaveLength(0);
  });

  it('saves a photo with its draft', async () => {
    await renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Foto’s nu klaarmaken' }));
    fireEvent.click(screen.getByRole('button', { name: 'use pasfoto' }));
    await pass();
    expect(potentials()).toEqual([expect.objectContaining({ ...DRAFT, photo_path: PHOTO })]);
  });

  it('erases the entry with "Gegevens wissen"', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await renderForm();
    type('Voornaam', 'Anass');
    await pass(800);
    fireEvent.click(screen.getByRole('button', { name: 'Gegevens wissen' }));
    await pass(2000);
    const [saved, erased] = potentials();
    expect(erased).toEqual({ token: saved.token, erase: true });
    expect(potentials()).toHaveLength(2);
  });

  it('names the entry in the registration and starts a new one for the next person', async () => {
    const view = await renderForm();
    await fillAndSend();
    const [sent] = bodiesOf('/registrations');
    const saved = potentials();
    expect(sent.potential_token).toBe(saved[0].token);
    // The change right before sending never went out as a save.
    expect(JSON.stringify(saved)).not.toContain('Aïsha');
    view.unmount();

    await renderForm();
    type('Voornaam', 'Maryam');
    await pass(800);
    expect(potentials().at(-1).token).not.toBe(sent.potential_token);
  });

  it('goes on with the same entry when the registration is refused', async () => {
    registration = () => Response.json({ code: 'DUPLICATE', error: 'Bekend' }, { status: 409 });
    await renderForm();
    await fillAndSend();
    const [sent] = bodiesOf('/registrations');
    expect(potentials().at(-1)).toMatchObject({
      token: sent.potential_token,
      fields: { first_name: 'Aïsha' },
    });
  });
});
