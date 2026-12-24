import { useState } from 'react';

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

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

function useFlow() {
  const [travelers, setTravelers] = useState<Record<string, number>>({ Volwassenen: 2 });
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({});
  const deps = {
    travelers,
    setTravelers,
    selectedExtras,
    setSelectedExtras,
    extras: EXTRAS,
    personTypes: [],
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
