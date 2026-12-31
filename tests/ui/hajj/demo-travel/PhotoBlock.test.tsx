import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DemoTravelHajjPage } from '@/components/hajj/demo-travel/DemoTravelHajjPage';

import {
  DEMO_ORG_SLUG,
  DEMO_SEASON_SLUG,
  demoTravelPageData,
} from '../../../stubs/hajj-demo-travel-page';

import type { PhotoSlotProps } from '@/components/hajj/demo-travel/PhotoSlot';
import type { HajjPageData, HajjTransport } from '@/lib/services/hajj-demo-travel/hajj-page-types';

// Card #861, Demo Travel: the photos are optional and sit in one collapsed block.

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
// The photo tool needs a canvas; here one button crops and one hands over the finished file.
vi.mock('@/components/hajj/demo-travel/PhotoSlot', () => ({
  PhotoSlot: (props: PhotoSlotProps) => (
    <div id={props.field && `f-${props.field}`} tabIndex={-1}>
      {props.isOptional && <span>(optioneel)</span>}
      <button type="button" onClick={() => props.onStepChange?.('crop')}>
        {`Snijd ${props.kind}`}
      </button>
      <button type="button" onClick={() => void props.onUse(new File(['x'], props.kind))}>
        {`Gebruik ${props.kind}`}
      </button>
    </div>
  ),
}));

const QUESTION = 'Je foto is nog niet opgeslagen. Toch versturen zonder foto?';
const WITHOUT = 'Je kunt je ook zonder foto’s aanmelden.';
const ONE_OF_TWO = 'Je mag ook één van de twee doen.';
const OPEN = 'Foto’s nu klaarmaken';
const CLOSE = 'Inklappen';
const pathOf = (kind: string) => `drafts/hajj/d/0/${kind}_1.png`;

const submit = vi.fn(async (_payload: Record<string, unknown>) => ({
  ok: true as const,
  registrationNumber: 'HAJJ-2027-00001',
}));
const transport: HajjTransport = {
  upload: vi.fn(async (kind) => ({ ok: true as const, path: pathOf(kind) })),
  submit,
  sendDeviceLink: vi.fn(),
  followPrices: vi.fn(),
  track: vi.fn(),
};

const hero = () => within(document.querySelector<HTMLElement>('[data-hero-card]')!);
const press = (name: string) => userEvent.click(hero().getByRole('button', { name }));
const slot = (field: string) => document.getElementById(`f-${field}`)!;

function renderPage(data: Partial<HajjPageData> = {}) {
  render(<DemoTravelHajjPage data={demoTravelPageData(data)} transport={transport} />);
}

async function toPhotos() {
  const user = userEvent.setup({ delay: null });
  const start = screen.queryByRole('button', { name: /Ik begin net/ });
  if (start) {
    await user.click(start);
  }
  await user.type(screen.getByLabelText('Voornaam'), 'Sara');
  await user.type(screen.getByLabelText('Achternaam'), 'Bakker');
  await user.click(screen.getByRole('radio', { name: 'Vrouw' }));
  await user.type(screen.getByLabelText('E-mailadres'), 'sara@example.com');
  await user.type(screen.getByLabelText('Telefoonnummer'), '0612345678');
  await user.type(screen.getByLabelText('Paspoortnummer'), 'NX0011235');
  await press('Naar je foto’s');
}

async function consentAndSend() {
  await press('Naar controle');
  await userEvent.click(screen.getByRole('checkbox', { name: /toestemming/ }));
  await press('Aanmelding versturen');
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});

describe('Demo Travel: the optional photos', () => {
  it('are in a collapsed block that says they are optional', async () => {
    renderPage();
    await toPhotos();

    const toggle = hero().getByRole('button', { name: OPEN });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(
      hero().getByRole('heading', { name: /Maak je foto’s alvast klaar voor Nusuk/ }),
    ).toHaveTextContent('Optioneel');
    expect(slot('photo_path')).not.toBeVisible();

    await userEvent.click(toggle);
    expect(hero().getByRole('button', { name: CLOSE })).toHaveAttribute('aria-expanded', 'true');
    expect(slot('photo_path')).toBeVisible();
    expect(hero().getByText(ONE_OF_TWO)).toBeInTheDocument();
    expect(hero().queryByText('(optioneel)')).not.toBeInTheDocument();
  });

  it('leave the registration possible without any of them', async () => {
    renderPage();
    await toPhotos();
    await press('Naar controle');
    expect(hero().getByText(WITHOUT)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: /toestemming/ }));
    await press('Aanmelding versturen');

    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]![0]).not.toHaveProperty('photo_path');
    expect(submit.mock.calls[0]![0]).not.toHaveProperty('passport_path');
  });

  it('have no block and no sentence when the season asks none', async () => {
    renderPage({ requirements: { pasfoto: 'hidden', passport: 'hidden' } });
    await toPhotos();

    expect(hero().queryByRole('button', { name: OPEN })).not.toBeInTheDocument();
    await press('Naar controle');
    expect(hero().queryByText(WITHOUT)).not.toBeInTheDocument();
  });

  it('are shown at once when the stored form holds one', () => {
    window.localStorage.setItem(
      `rihlaah-hajj-formulier-${DEMO_ORG_SLUG}-${DEMO_SEASON_SLUG}`,
      JSON.stringify({ photo_path: pathOf('pasfoto') }),
    );
    renderPage();
    const start = screen.queryByRole('button', { name: /Ik begin net/ });
    if (start) {
      fireEvent.click(start);
    }

    expect(screen.getByRole('button', { name: CLOSE, hidden: true })).toBeInTheDocument();
  });
});

describe('Demo Travel: a photo that was chosen but not saved', () => {
  async function sendWithOpenCrop() {
    renderPage();
    await toPhotos();
    await press(OPEN);
    await press('Gebruik passport');
    await press('Snijd pasfoto');
    await press(CLOSE);
    await consentAndSend();
  }

  it('asks first; "Terug" sends nothing and goes to that slot', async () => {
    await sendWithOpenCrop();

    expect(screen.getByRole('dialog', { name: QUESTION })).toBeInTheDocument();
    expect(submit).not.toHaveBeenCalled();
    await press('Terug');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(hero().getByRole('button', { name: CLOSE })).toBeInTheDocument();
    expect(slot('photo_path')).toHaveFocus();
    expect(submit).not.toHaveBeenCalled();
  });

  it('treats Escape as "Terug"', async () => {
    await sendWithOpenCrop();
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(submit).not.toHaveBeenCalled();
  });

  it('sends without that photo and keeps the saved one', async () => {
    await sendWithOpenCrop();
    await press('Versturen zonder foto');

    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]![0]).toMatchObject({ passport_path: pathOf('passport') });
    expect(submit.mock.calls[0]![0]).not.toHaveProperty('photo_path');
  });
});
