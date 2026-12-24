import { useState } from 'react';

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { upgradeToggleDelta } from '@/lib/booking-extras/extra-limits';
import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

import type * as NextIntl from 'next-intl';

import { useBookingHandlers } from '@/app/(public)/book/[orgSlug]/[tripSlug]/useBookingFlow';

vi.mock('next-intl', async (importOriginal) => ({
  ...(await importOriginal<typeof NextIntl>()),
  useLocale: () => 'nl',
  useTranslations: () => (key: string) => key,
}));

const EXTRAS = [
  { name: 'Diner', category: 'dinner' },
  { name: 'Koffer', category: 'baggage' },
];
const DINNER = 'extra-0-Diner';
const SUITCASE = 'extra-1-Koffer';

interface FlowSetup {
  extras?: Record<string, unknown>[];
  travelers?: Record<string, number>;
  personTypes?: typeof DEFAULT_PERSON_TYPES;
}

function useFlow(setup: FlowSetup = {}) {
  const [travelers, setTravelers] = useState<Record<string, number>>(
    setup.travelers ?? { Volwassenen: 2 },
  );
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({});
  const deps = {
    travelers,
    setTravelers,
    selectedExtras,
    setSelectedExtras,
    extras: setup.extras ?? EXTRAS,
    personTypes: setup.personTypes ?? [],
    trackEvent: vi.fn(async () => {}),
  };
  const handlers = useBookingHandlers(deps as unknown as Parameters<typeof useBookingHandlers>[0]);
  return { handlers, selectedExtras };
}

describe('booking flow extra limits (card #795)', () => {
  it('stops at max x persons and lowers the quantity when a person leaves', () => {
    const { result } = renderHook(() => useFlow());
    for (let click = 0; click < 3; click += 1) {
      act(() => result.current.handlers.updateExtra(DINNER, 1));
    }
    act(() => result.current.handlers.updateExtra(SUITCASE, 4));

    expect(result.current.selectedExtras).toEqual({ [DINNER]: 2, [SUITCASE]: 4 });

    act(() => result.current.handlers.updateTraveler('Volwassenen', -1));

    expect(result.current.selectedExtras).toEqual({ [DINNER]: 1, [SUITCASE]: 4 });
  });
});

// Card #811: 2 adults, 1 child with a bed and 1 baby without one; a hotel upgrade of 600 p.p.
const UPGRADE = 'extra-0-Upgrade';
const upgradeSetup: FlowSetup = {
  extras: [
    {
      name: 'Upgrade',
      category: 'hotel_upgrade',
      trip_accommodation_id: 'address',
      price_per_person: 600,
    },
  ],
  travelers: { Volwassenen: 2, Kinderen: 1, "Baby's": 1 },
  personTypes: DEFAULT_PERSON_TYPES,
};
const THREE_BEDS = 3;

describe('booking flow hotel upgrade (card #811)', () => {
  function selectUpgrade(flow: ReturnType<typeof useFlow>) {
    act(() =>
      flow.handlers.updateExtra(UPGRADE, upgradeToggleDelta(0, { all: 4, withBed: THREE_BEDS })),
    );
  }

  it('is the persons with a bed once selected and follows adults added and removed', () => {
    const { result } = renderHook(() => useFlow(upgradeSetup));
    selectUpgrade(result.current);
    expect(result.current.selectedExtras).toEqual({ [UPGRADE]: THREE_BEDS });

    act(() => result.current.handlers.updateTraveler('Volwassenen', 1));
    expect(result.current.selectedExtras).toEqual({ [UPGRADE]: 4 });

    act(() => result.current.handlers.updateTraveler('Volwassenen', -1));
    act(() => result.current.handlers.updateTraveler('Volwassenen', -1));
    expect(result.current.selectedExtras).toEqual({ [UPGRADE]: 2 });
  });

  it('does not change when a baby without a bed is added', () => {
    const { result } = renderHook(() => useFlow(upgradeSetup));
    selectUpgrade(result.current);

    act(() => result.current.handlers.updateTraveler("Baby's", 1));

    expect(result.current.selectedExtras).toEqual({ [UPGRADE]: THREE_BEDS });
  });

  it('does not select an upgrade that is off when an adult is added', () => {
    const { result } = renderHook(() => useFlow(upgradeSetup));

    act(() => result.current.handlers.updateTraveler('Volwassenen', 1));

    expect(result.current.selectedExtras).toEqual({});
  });

  it('switches off when the last person with a bed is removed', () => {
    const setup = { ...upgradeSetup, travelers: { Volwassenen: 1, "Baby's": 1 } };
    const { result } = renderHook(() => useFlow(setup));
    act(() => result.current.handlers.updateExtra(UPGRADE, 1));
    expect(result.current.selectedExtras).toEqual({ [UPGRADE]: 1 });

    act(() => result.current.handlers.updateTraveler('Volwassenen', -1));

    expect(result.current.selectedExtras).toEqual({ [UPGRADE]: 0 });
  });
});
