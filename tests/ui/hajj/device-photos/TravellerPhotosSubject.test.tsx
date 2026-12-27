import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import TravellerPhotos from '@/components/hajj/device-photos/TravellerPhotos';
import {
  GuideRegistrationProvider,
  NO_GUIDE_REGISTRATION,
} from '@/components/hajj/guide/GuideRegistrationContext';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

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

// Guide step 2: the photo tool in a fellow traveller's block speaks about that person, and opens
// the back camera. The visitor's own block speaks to the visitor.

async function renderPhotos(locale: EnabledLocale) {
  render(
    <>
      <GuideRegistrationProvider value={{ ...NO_GUIDE_REGISTRATION, companionCount: 1 }}>
        <TravellerPhotos
          orgSlug="test-org"
          seasonSlug="2027"
          organizationName="Testreizen"
          maxPersons={3}
        />
      </GuideRegistrationProvider>
    </>,
    { wrapper: await intlWrapper(locale) },
  );
}

const block = (person: number) => screen.getByTestId(`hajj-person-photos-${person}`);
const cameraOf = (person: number) => within(block(person)).getByTestId('photo-camera-pasfoto');

describe('whose photo a block of step 2 makes', () => {
  it('speaks about the traveller there, to the visitor in the own block', async () => {
    await renderPhotos('nl');

    expect(within(block(1)).getByText(/een foto van deze reiziger/)).toBeInTheDocument();
    // The block itself may still address the reader ("je kunt dit blok overslaan").
    expect(block(1).textContent).not.toMatch(
      /jezelf|selfie|\bje (?:paspoort|gezicht|schouders)\b/i,
    );
    expect(within(block(0)).getByText(/een foto van jezelf/)).toBeInTheDocument();
  });

  it.each(['en', 'ar'] as const)('%s: has its own words for the traveller', async (locale) => {
    await renderPhotos(locale);

    const helpOf = (person: number) =>
      within(block(person)).getByTestId('hajj-photo-slot-pasfoto').textContent;
    expect(helpOf(1)).not.toBe(helpOf(0));
  });

  it('opens the front camera only for the visitor’s own photo', async () => {
    await renderPhotos('nl');

    expect(cameraOf(0)).toHaveAttribute('capture', 'user');
    expect(cameraOf(1)).toHaveAttribute('capture', 'environment');
  });
});
