import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import TripCard from '@/components/ui/TripCard';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the trip card of the dashboard. Dutch stays as it was; English and
// Arabic get their own words, a translated range word and isolated dates.

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const FUTURE_TRIP = {
  id: 'trip-1',
  trip_name: 'LOADTEST trip 1',
  start_date: '2099-01-13',
  end_date: '2099-01-23',
  pilgrim_count: 2,
  guides_info: null,
};

describe('trip card in every language', () => {
  it('keeps the Dutch copy', async () => {
    render(<TripCard trip={FUTURE_TRIP} />, { wrapper: await intlWrapper('nl') });

    expect(screen.getByText('13-01-2099 t/m 23-01-2099')).toBeInTheDocument();
    expect(screen.getByText('Nog niet op reis')).toBeInTheDocument();
    expect(screen.getByAltText('Begeleider')).toBeInTheDocument();
    expect(screen.getByAltText('Pelgrims')).toBeInTheDocument();
    expect(screen.getByAltText('Locatie')).toBeInTheDocument();
    expect(screen.getByAltText('Navigeer')).toBeInTheDocument();
  });

  it('speaks English', async () => {
    render(<TripCard trip={FUTURE_TRIP} />, { wrapper: await intlWrapper('en') });

    expect(screen.getByText('13-01-2099 to 23-01-2099')).toBeInTheDocument();
    expect(screen.getByText('Not on the trip yet')).toBeInTheDocument();
    expect(screen.getByAltText('Guide')).toBeInTheDocument();
    expect(screen.getByAltText('Pilgrims')).toBeInTheDocument();
  });

  it('speaks Arabic with each date isolated', async () => {
    render(<TripCard trip={FUTURE_TRIP} />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByText('لم تبدأ الرحلة بعد')).toBeInTheDocument();
    expect(screen.getByText('⁦13-01-2099⁩ حتى ⁦23-01-2099⁩')).toBeInTheDocument();
    expect(screen.getByAltText('المرشد')).toBeInTheDocument();
  });

  it('keeps a trip name that starts with a digit in its own order', async () => {
    const trip = { ...FUTURE_TRIP, trip_name: '2027 Umrah' };
    render(<TripCard trip={trip} />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByText('2027 Umrah').tagName).toBe('BDI');
  });
});
