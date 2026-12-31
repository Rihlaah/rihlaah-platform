import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { storageKeyFor } from '@/lib/services/hajj/guide-state';
import { parseStoredValues } from '@/lib/services/hajj-demo-travel/hajj-form-values';
import { DemoTravelHajjPage } from '@/components/hajj/demo-travel/DemoTravelHajjPage';

import {
  DEMO_ORG_SLUG,
  DEMO_SEASON_SLUG,
  demoTravelPageData,
} from '../../../stubs/hajj-demo-travel-page';

import type { HajjTransport } from '@/lib/services/hajj-demo-travel/hajj-page-types';

// Demo Travel: a photo that fails to upload for a technical reason must not stop the registration.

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
  PhotoSlot: (props: {
    kind: string;
    isNotSent?: boolean;
    onUse: (file: File) => Promise<string | null>;
  }) => (
    <div>
      <button type="button" onClick={() => void props.onUse(new File(['x'], props.kind))}>
        {`Gebruik ${props.kind}`}
      </button>
      {props.isNotSent && <p>{`${props.kind} niet gelukt`}</p>}
    </div>
  ),
}));

const submit = vi.fn(async () => ({ ok: true as const, registrationNumber: 'HAJJ-2027-00001' }));

function transportFailing(isTechnical: boolean): HajjTransport {
  return {
    upload: vi.fn(async () => ({
      ok: false as const,
      code: 'INVALID',
      message: 'mislukt',
      isTechnical,
    })),
    submit,
    sendDeviceLink: vi.fn(),
    followPrices: vi.fn(),
    track: vi.fn(),
  };
}

const heroCard = () => within(document.querySelector<HTMLElement>('[data-hero-card]')!);

async function uploadThenSend(transport: HajjTransport) {
  const user = userEvent.setup({ delay: null });
  window.localStorage.setItem(
    storageKeyFor(DEMO_ORG_SLUG, DEMO_SEASON_SLUG),
    JSON.stringify({ current: 'e-wallet', registrationNumber: 'HAJJ-2027-00000' }),
  );
  const data = demoTravelPageData({ requirements: { pasfoto: 'optional', passport: 'optional' } });
  render(<DemoTravelHajjPage data={data} transport={transport} />);
  // The form for a further person opens with one press, the same form as the first.
  await user.click(heroCard().getByRole('button', { name: 'Nog iemand aanmelden' }));
  await user.click(screen.getByRole('radio', { name: 'Vrouw' }));
  await user.type(screen.getByLabelText('Voornaam'), 'Sara');
  await user.type(screen.getByLabelText('Achternaam'), 'Bakker');
  await user.type(screen.getByLabelText('E-mailadres'), 'sara@example.com');
  await user.type(screen.getByLabelText('Telefoonnummer'), '0612345678');
  await user.type(screen.getByLabelText('Paspoortnummer'), 'NX0011235');
  await user.click(screen.getByRole('button', { name: 'Naar je foto’s' }));
  await user.click(heroCard().getByRole('button', { name: 'Foto’s nu klaarmaken' }));
  await user.click(heroCard().getByRole('button', { name: 'Gebruik pasfoto' }));
  await user.click(screen.getByRole('button', { name: 'Naar controle' }));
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

describe('Demo Travel: a photo that fails to upload', () => {
  it('lets the registration go out and says which photo is still needed', async () => {
    const transport = transportFailing(true);
    await uploadThenSend(transport);
    expect(screen.getByText('Pasfoto niet verstuurd')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: /toestemming/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Aanmelding versturen' }));

    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ photos_failed: ['photo_path'] }));
    expect(transport.track).toHaveBeenCalledWith('submit_error', { target: 'upload_pasfoto' });
    expect((await screen.findAllByText(/je pasfoto is nog niet bij ons/)).length).toBeGreaterThan(
      0,
    );
  });

  it('notes nothing as not sent after a refused picture', async () => {
    await uploadThenSend(transportFailing(false));

    expect(screen.queryByText('pasfoto niet gelukt')).not.toBeInTheDocument();
    expect(screen.queryByText('Pasfoto niet verstuurd')).not.toBeInTheDocument();
  });

  it('keeps the note over a reload', () => {
    const stored = JSON.stringify({ photos_failed: ['photo_path', 'other'] });
    expect(parseStoredValues(stored).photos_failed).toEqual(['photo_path']);
    expect(parseStoredValues(JSON.stringify({ photos_failed: {} })).photos_failed).toEqual([]);
  });
});
