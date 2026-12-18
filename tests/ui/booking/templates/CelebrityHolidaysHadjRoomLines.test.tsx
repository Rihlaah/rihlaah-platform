import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import CelebrityHolidaysHadjRooms from '@/components/booking/templates/CelebrityHolidaysHadjRooms';

/**
 * Trello #215: the room card lists whatever description lines the
 * organizer configured for that room type. A line left empty must simply
 * be skipped -- no empty check-mark bullet, no crash.
 */
function renderRooms(roomtypes: Parameters<typeof CelebrityHolidaysHadjRooms>[0]['roomtypes']) {
  return render(
    <CelebrityHolidaysHadjRooms
      roomtypes={roomtypes}
      selectedRooms={{}}
      handleRoomChange={() => {}}
      isSoldOut={false}
    />,
  );
}

describe('CelebrityHolidaysHadjRooms description lines', () => {
  it('renders the configured lines of every room type', () => {
    renderRooms([
      {
        id: 'r1',
        room_type: '1-persoons',
        price_per_person: 2675,
        description_1: 'Medina: 100m | Mekka: 200m',
        description_2: 'Luxe en comfort',
        description_3: 'Incl. ontbijt, diner optioneel',
      },
      {
        id: 'r2',
        room_type: '2-persoons',
        price_per_person: 1999,
        description_1: 'Hotel A: 5 sterren',
        description_2: 'Hotel A: 50m',
        description_3: 'Hotel B: halfpension',
      },
    ]);

    expect(screen.getByText('Medina: 100m | Mekka: 200m')).toBeTruthy();
    expect(screen.getByText('Hotel A: 5 sterren')).toBeTruthy();
  });

  it('shows field 3 next to the star instead of as a check line', () => {
    const { container } = renderRooms([
      {
        id: 'r1',
        room_type: '1-persoons',
        price_per_person: 2675,
        description_1: 'Regel een',
        description_2: 'Regel twee',
        description_3: '4 sterren',
      },
    ]);

    expect(screen.getByText('4 sterren')).toBeTruthy();
    expect(screen.queryByText('5 sterren')).toBeNull();
    expect(container.querySelectorAll('h3 + div > *')).toHaveLength(2);
  });

  it('falls back to "5 sterren" when field 3 is empty', () => {
    renderRooms([
      {
        id: 'r1',
        room_type: '1-persoons',
        price_per_person: 2675,
        description_1: 'Regel een',
        description_3: '  ',
      },
    ]);

    expect(screen.getByText('5 sterren')).toBeTruthy();
  });

  it('skips empty lines instead of rendering an empty bullet', () => {
    const { container } = renderRooms([
      {
        id: 'r1',
        room_type: '3-persoons',
        price_per_person: 1500,
        description_1: 'Alleen deze regel',
        description_2: null,
        description_3: '',
      },
    ]);

    const lines = container.querySelectorAll('h3 + div > *');
    expect(lines).toHaveLength(1);
    expect(lines[0].textContent).toContain('Alleen deze regel');
  });
});
