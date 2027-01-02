import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import PelgrimsPage from '@/app/dashboard/organisator/pelgrims/page';

// Card #703: a long Latin trip name in the pilgrims table must wrap inside its
// cell and stay isolated, so right-to-left text does not clip it at the start.

const LONG_TRIP_NAME = 'loadtest-local-usecases-20261214-200809 trip 2';

const PILGRIM = {
  id: 'p-1',
  first_name: 'Yusuf',
  last_name: 'Aydin',
  email: 'yusuf@example.com',
  mobile: null,
  profile_photo_url: null,
  trip_pilgrims: [{ pilgrim_id: 'p-1', trips: { trip_name: LONG_TRIP_NAME, status: 'active' } }],
};

const STAFF = { ...PILGRIM, id: 'p-2', first_name: 'Nora', last_name: 'Said', is_staff: true };

let pilgrimRows: unknown[] = [PILGRIM];

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/organizer/OwnAppSignInNotice', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' } }),
}));
vi.mock('@/hooks/queries/usePilgrims', () => ({
  usePilgrims: () => ({ data: pilgrimRows, isPending: false, isError: false }),
  usePilgrimsCount: () => ({ data: 1 }),
}));

describe('pilgrims list trip column', () => {
  it.each(['nl', 'en', 'ar'] as const)('wraps and isolates the trip name in %s', async (locale) => {
    render(<PelgrimsPage />, { wrapper: await intlWrapper(locale) });

    const tripName = screen.getByText(LONG_TRIP_NAME);
    expect(tripName.tagName).toBe('BDI');
    const cell = tripName.closest('td');
    expect(cell).toHaveClass('whitespace-normal', 'break-words');
  });
});

describe('pilgrims list staff label (#869)', () => {
  it.each([
    ['nl', 'Reismedewerker'],
    ['en', 'Travel staff'],
    ['ar', 'موظف سفر'],
  ] as const)('labels only the staff pilgrim in %s', async (locale, label) => {
    pilgrimRows = [PILGRIM, STAFF];
    render(<PelgrimsPage />, { wrapper: await intlWrapper(locale) });

    expect(screen.getAllByText(label)).toHaveLength(1);
    expect(screen.getByText(label).closest('tr')).toHaveTextContent('Said');
  });
});
