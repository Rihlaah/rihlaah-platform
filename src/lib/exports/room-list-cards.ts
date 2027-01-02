/** The sections and room cards of the check report of `export-room-list`: what the PDF shows. */

export interface RoomListCardOccupant {
  /** Null for a guide and for an "Organisator (app)". */
  pilgrim_id: string | null;
  name: string;
  /** The letter behind the name, when the card carries none. */
  letter: string | null;
  yellow: boolean;
  /** Set for a person without a bed. */
  bedless_label: string | null;
  guide_id?: string;
  is_guide?: boolean;
  /** Card #869: an app organizer, who has no pilgrim row. */
  user_id?: string;
  /** Card #869: staff, marked "(MEDEWERKER)" in the file. */
  is_staff?: boolean;
  // Card #867. Null and false for a guide, and on an older backend.
  booking_id: string | null;
  booking_number: string | null;
  booking_pilgrim_id: string | null;
  link_group: string | null;
  /** The stored flag of the person. */
  unlinked: boolean;
}

export interface RoomListCard {
  room_id: string;
  /** The one letter of the whole card, or null. */
  letter: string | null;
  yellow: boolean;
  /** Card #867: a person with a bed in this room is unlinked. */
  unlinked: boolean;
  occupants: RoomListCardOccupant[];
}

export interface RoomListSection {
  label: string;
  places: number;
  room_count: number;
  pilgrim_count: number;
  /** Guides in these rooms; missing when an older backend does not report them. */
  guide_count?: number;
  /** App organizers in these rooms; missing on an older backend. */
  organizer_count?: number;
  /** Missing when an older backend does not report them. */
  cards?: RoomListCard[];
}

type LinkingFields =
  'booking_id' | 'booking_number' | 'booking_pilgrim_id' | 'link_group' | 'unlinked';

type RawOccupant = Omit<RoomListCardOccupant, LinkingFields> &
  Partial<Pick<RoomListCardOccupant, LinkingFields>>;

type RawCard = Omit<RoomListCard, 'unlinked' | 'occupants'> & {
  unlinked?: boolean;
  occupants?: RawOccupant[];
};

export type RawRoomListSection = Omit<RoomListSection, 'cards'> & { cards?: RawCard[] };

function normalizeOccupant(occupant: RawOccupant): RoomListCardOccupant {
  return {
    ...occupant,
    booking_id: occupant.booking_id ?? null,
    booking_number: occupant.booking_number ?? null,
    booking_pilgrim_id: occupant.booking_pilgrim_id ?? null,
    link_group: occupant.link_group ?? null,
    unlinked: occupant.unlinked ?? false,
  };
}

function normalizeCard(card: RawCard): RoomListCard {
  return {
    ...card,
    unlinked: card.unlinked ?? false,
    occupants: (card.occupants ?? []).map(normalizeOccupant),
  };
}

export function normalizeSection(section: RawRoomListSection): RoomListSection {
  return { ...section, cards: (section.cards ?? []).map(normalizeCard) };
}
