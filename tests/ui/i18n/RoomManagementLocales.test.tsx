import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { buildRoomRemovalMessage } from '@/lib/helpers/room-removal-message';
import { translatorFor } from '@/lib/i18n/server/translator';

import { intlWrapper } from '../../stubs/intl-wrapper';

import RoomManagementPage from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page';

// Card #703: the room allocation page in Dutch, English and Arabic.

const handlers = new Proxy({}, { get: () => vi.fn() });
const state = {
  loading: false,
  error: null,
  trip: { status: 'active' },
  accommodation: { hotel_name: 'Hotel Makkah', check_in_date: '2027-05-01', check_out_date: null },
  roomTypeCounts: [{ id: 'r1', room_type: '2-persoons', count: 3, places: 2, remarks: null }],
  roomAvailability: [],
  unassignedPilgrims: [],
  unassignedPilgrimsWithReasons: [],
  searchQuery: '',
  editingAvailability: false,
  roomTypes: [],
  availableAccommodations: [],
  selectedSourceAccommodation: '',
};

// The page of a stay reaches the data layer, which makes a client on import.
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock(
  '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-room-management',
  () => ({
    MINIMUM_ROOM_PLACES: 1,
    useRoomManagement: () => ({ state, handlers }),
  }),
);
vi.mock(
  '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-occupancy-person-types',
  () => ({
    useOccupancyPersonTypes: () => ({ personTypes: [], personTypeLabelByPilgrimId: new Map() }),
  }),
);
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));

describe('room allocation page', () => {
  it('keeps the Dutch copy', async () => {
    render(<RoomManagementPage />, { wrapper: await intlWrapper('nl') });
    expect(screen.getByText('Kamerbeschikbaarheid')).toBeInTheDocument();
    expect(screen.getByText('01-05-2027')).toBeInTheDocument();
    expect(screen.getByText('Niet ingevuld')).toBeInTheDocument();
  });

  it('speaks English', async () => {
    render(<RoomManagementPage />, { wrapper: await intlWrapper('en') });
    expect(screen.getByText('Room availability')).toBeInTheDocument();
    expect(screen.getByText('Room allocation')).toBeInTheDocument();
    expect(screen.getByText('Not filled in')).toBeInTheDocument();
  });

  it('speaks Arabic', async () => {
    render(<RoomManagementPage />, { wrapper: await intlWrapper('ar') });
    expect(screen.getByText('توفر الغرف')).toBeInTheDocument();
    expect(screen.getByText('توزيع الغرف', { selector: 'h2, h3' })).toBeInTheDocument();
  });
});

describe('room removal message', () => {
  const summary = {
    affectedRooms: [{ room_number: '101', room_type: '2-persoons', assignments: [{}] }],
    totalAffectedPilgrims: 1,
  };

  it('reads in English', async () => {
    const translate = await translatorFor('en', 'trips.rooms.removal');
    expect(buildRoomRemovalMessage(summary, translate, 'en')).toBe(
      'The following rooms will be removed: Room 101 (2-persoons). 1 travellers will be taken out of their room.',
    );
  });

  it('reads in Arabic', async () => {
    const translate = await translatorFor('ar', 'trips.rooms.removal');
    expect(buildRoomRemovalMessage(summary, translate, 'ar')).toContain('الغرفة 101');
  });
});
