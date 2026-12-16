import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import GuideBadge from '@/components/organizer/room-guides/GuideBadge';
import RoomGuideRows from '@/components/organizer/room-guides/RoomGuideRows';
import RoomOccupantNames from '@/components/organizer/room-guides/RoomOccupantNames';
import TripGuidesPanel from '@/components/organizer/room-guides/TripGuidesPanel';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { TripGuideEntry } from '@/lib/helpers/room-guides';
import type {
  GroupGuide,
  Pilgrim,
  RoomAssignment,
  RoomAvailability,
  RoomGuideAssignment,
} from '@/lib/types';

/**
 * Card #680: guides placed in a hotel room are shown like an occupant with a "Begeleider" badge, and
 * the organiser can add, move and remove them on the edit screen.
 */

const AMINA: GroupGuide = { id: 'g-amina', first_name: 'Amina', last_name: 'Bakker' };
const YUSUF: GroupGuide = { id: 'g-yusuf', first_name: 'Yusuf', last_name: 'Aydin' };

function pilgrimAssignment(id: string, firstName: string, lastName: string): RoomAssignment {
  return {
    id: `assignment-${id}`,
    room_availability_id: 'room-1',
    pilgrim_id: id,
    assigned_at: '2026-12-13T00:00:00Z',
    pilgrim: { id, first_name: firstName, last_name: lastName } as Pilgrim,
  };
}

function guideAssignment(id: string, guide: GroupGuide): RoomGuideAssignment {
  return {
    id,
    guide_id: guide.id,
    assigned_at: '2026-12-13T00:00:00Z',
    guide: { ...guide, gender: 'female' },
  };
}

function room(id: string, roomNumber: string, places = 2, guides: RoomGuideAssignment[] = []) {
  return {
    id,
    accommodation_id: 'acc-1',
    room_number: roomNumber,
    room_type: '2-persoons',
    places,
    is_available: true,
    created_at: '',
    updated_at: '',
    guide_assignments: guides,
  } as RoomAvailability;
}

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

function renderInDutch(ui: React.ReactElement) {
  return render(ui, { wrapper });
}

describe('GuideBadge', () => {
  it('labels the person as a guide', () => {
    renderInDutch(<GuideBadge />);

    expect(screen.getByText('Begeleider')).toBeInTheDocument();
  });
});

describe('RoomOccupantNames', () => {
  const PILGRIMS = [
    pilgrimAssignment('p1', 'Ahmed', 'Ali'),
    pilgrimAssignment('p2', 'Sara', 'Ali'),
  ];

  it('lists the pilgrims comma-separated, exactly as before, when no guide is placed', () => {
    const { container } = renderInDutch(
      <RoomOccupantNames assignments={PILGRIMS} guideAssignments={[]} />,
    );

    expect(container).toHaveTextContent('Ahmed Ali, Sara Ali');
    expect(screen.queryByText('Begeleider')).not.toBeInTheDocument();
  });

  it('lists a guide after the pilgrims, with the Begeleider badge', () => {
    const { container } = renderInDutch(
      <RoomOccupantNames
        assignments={PILGRIMS}
        guideAssignments={[guideAssignment('rga-1', AMINA)]}
      />,
    );

    expect(container).toHaveTextContent('Ahmed Ali, Sara Ali, Amina BakkerBegeleider');
    expect(screen.getAllByText('Begeleider')).toHaveLength(1);
  });

  it('lists a room that holds only a guide', () => {
    const { container } = renderInDutch(
      <RoomOccupantNames assignments={[]} guideAssignments={[guideAssignment('rga-1', AMINA)]} />,
    );

    expect(container).toHaveTextContent('Amina BakkerBegeleider');
  });

  it('falls back to the trip guides when the embed carries no guide', () => {
    const bare = { id: 'rga-1', guide_id: YUSUF.id, assigned_at: '2026-12-13T00:00:00Z' };

    const { container } = renderInDutch(
      <RoomOccupantNames assignments={[]} guideAssignments={[bare]} tripGuides={[YUSUF]} />,
    );

    expect(container).toHaveTextContent('Yusuf AydinBegeleider');
  });
});

describe('RoomGuideRows', () => {
  const assignments = [guideAssignment('rga-1', AMINA)];

  it('shows each guide with the Begeleider badge', () => {
    renderInDutch(
      <RoomGuideRows guideAssignments={assignments} saving={false} onRemoveGuide={vi.fn()} />,
    );

    expect(screen.getByText('Amina Bakker')).toBeInTheDocument();
    expect(screen.getByText('Begeleider')).toBeInTheDocument();
  });

  it('removes the guide through an icon button with an accessible name', async () => {
    const onRemoveGuide = vi.fn();
    renderInDutch(
      <RoomGuideRows guideAssignments={assignments} saving={false} onRemoveGuide={onRemoveGuide} />,
    );

    await userEvent.click(
      screen.getByRole('button', { name: 'Amina Bakker uit kamer verwijderen' }),
    );

    expect(onRemoveGuide).toHaveBeenCalledWith('rga-1');
  });

  it('disables the remove button while a change is saving', () => {
    renderInDutch(<RoomGuideRows guideAssignments={assignments} saving onRemoveGuide={vi.fn()} />);

    expect(
      screen.getByRole('button', { name: 'Amina Bakker uit kamer verwijderen' }),
    ).toBeDisabled();
  });

  it('renders nothing for a room without guides', () => {
    const { container } = renderInDutch(
      <RoomGuideRows guideAssignments={[]} saving={false} onRemoveGuide={vi.fn()} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});

describe('TripGuidesPanel', () => {
  const unplaced: TripGuideEntry = { guide: AMINA, room: null, assignmentId: null };
  const inRoomOne: TripGuideEntry = {
    guide: YUSUF,
    room: { id: 'room-1', room_number: '101' },
    assignmentId: 'rga-9',
  };

  function renderPanel(
    entries: TripGuideEntry[],
    selectedRoom: RoomAvailability | null,
    overrides: Partial<{ saving: boolean }> = {},
  ) {
    const onAddGuide = vi.fn();
    const onMoveGuide = vi.fn();
    renderInDutch(
      <TripGuidesPanel
        entries={entries}
        selectedRoom={selectedRoom}
        saving={overrides.saving ?? false}
        onAddGuide={onAddGuide}
        onMoveGuide={onMoveGuide}
      />,
    );
    return { onAddGuide, onMoveGuide };
  }

  it('renders nothing when the trip has no guides', () => {
    renderPanel([], room('room-2', '102'));

    expect(
      screen.queryByRole('region', { name: 'Begeleiders van deze reis' }),
    ).not.toBeInTheDocument();
  });

  it('adds a guide without a room to the selected room', async () => {
    const { onAddGuide } = renderPanel([unplaced], room('room-2', '102'));

    expect(screen.getByText('Niet in een kamer')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Amina Bakker toevoegen aan kamer 102' }),
    );

    expect(onAddGuide).toHaveBeenCalledWith('g-amina');
  });

  it('moves a guide who sits in another room of the hotel to the selected room', async () => {
    const { onMoveGuide } = renderPanel([inRoomOne], room('room-2', '102'));

    expect(screen.getByText('Kamer 101')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Yusuf Aydin verplaatsen naar kamer 102' }),
    );

    expect(onMoveGuide).toHaveBeenCalledWith('g-yusuf');
  });

  it('offers no add or move for a guide who sits in the selected room', () => {
    renderPanel([inRoomOne], room('room-1', '101'));

    expect(screen.getByText('In deze kamer')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the Begeleider badge on every listed guide', () => {
    renderPanel([unplaced, inRoomOne], room('room-2', '102'));

    const panel = screen.getByRole('region', { name: 'Begeleiders van deze reis' });
    expect(within(panel).getAllByText('Begeleider')).toHaveLength(2);
  });

  it('disables the actions until a room is selected', () => {
    renderPanel([unplaced, inRoomOne], null);

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect(buttons.every((button) => button.hasAttribute('disabled'))).toBe(true);
    expect(buttons[0]).toHaveAttribute('title', 'Selecteer eerst een kamer');
  });

  it('disables the actions when the selected room is full: a guide takes a bed', () => {
    const full = room('room-2', '102', 1, [guideAssignment('rga-5', AMINA)]);
    const { onAddGuide } = renderPanel([{ ...unplaced, guide: YUSUF }], full);

    const button = screen.getByRole('button', { name: 'Yusuf Aydin toevoegen aan kamer 102' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', 'Kamer is vol');
    expect(onAddGuide).not.toHaveBeenCalled();
  });

  it('disables the actions while a change is saving', () => {
    renderPanel([unplaced], room('room-2', '102'), { saving: true });

    expect(screen.getByRole('button', { name: /Amina Bakker toevoegen/ })).toBeDisabled();
  });
});
