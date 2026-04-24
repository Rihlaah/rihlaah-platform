import type { BookingLine } from '@/emails/BookingConfirmationEmail';

interface BookingPilgrimRecord {
  person_type_label: string | null;
  preferred_roomtype: string | null;
}

interface GroupedPilgrim {
  count: number;
  personTypeLabel: string;
  roomType: string;
}

interface RoomSelectionRecord {
  room_type_label?: string;
  unit_price_per_person?: number;
}

interface ExtrasSelectionRecord {
  name?: string;
  extra_name?: string;
  quantity?: number;
  unit_price?: number;
  price_per_person?: number;
  total_price?: number;
}

function isBabyPilgrim(personTypeLabel: string, roomType: string): boolean {
  if (roomType) {
    return false;
  }
  const lower = personTypeLabel.toLowerCase();
  return lower.includes('baby') || lower.includes("baby's");
}

function groupPilgrimsByTypeAndRoom(pilgrims: BookingPilgrimRecord[]) {
  const grouped = new Map<string, GroupedPilgrim>();
  let babyCount = 0;

  for (const pilgrim of pilgrims) {
    const personTypeLabel = pilgrim.person_type_label || 'Volwassenen';
    const roomType = pilgrim.preferred_roomtype || '';

    if (isBabyPilgrim(personTypeLabel, roomType)) {
      babyCount++;
      continue;
    }

    if (!roomType) {
      continue;
    }

    const key = `${personTypeLabel}|${roomType}`;
    const existing = grouped.get(key);

    if (existing) {
      existing.count++;
    } else {
      grouped.set(key, { count: 1, personTypeLabel, roomType });
    }
  }

  return { grouped, babyCount };
}

const PLURAL_SUFFIX_LENGTH = 2;

const SINGULAR_MAP: Record<string, string> = {
  Volwassenen: 'Volwassene',
  Kinderen: 'Kind',
};

function singularizePersonType(label: string): string {
  if (SINGULAR_MAP[label]) {
    return SINGULAR_MAP[label];
  }
  if (label.endsWith('en')) {
    return label.slice(0, -PLURAL_SUFFIX_LENGTH);
  }
  return label;
}

function findRoomPrice(roomType: string, roomSelection: RoomSelectionRecord[] | undefined): number {
  const match = roomSelection?.find((room) => room.room_type_label === roomType);
  return match?.unit_price_per_person || 0;
}

function buildPilgrimLines(
  grouped: Map<string, GroupedPilgrim>,
  roomSelection: RoomSelectionRecord[] | undefined,
): BookingLine[] {
  const lines: BookingLine[] = [];

  grouped.forEach((group) => {
    const unitPrice = findRoomPrice(group.roomType, roomSelection);
    const label = `${singularizePersonType(group.personTypeLabel)} - ${group.roomType}`;

    lines.push({
      description: label,
      quantity: group.count,
      unitPrice,
      total: group.count * unitPrice,
    });
  });

  return lines;
}

function buildBabyLine(babyCount: number): BookingLine {
  return {
    description: 'Baby (op kamer bij ouders)',
    quantity: babyCount,
    unitPrice: 0,
    total: 0,
  };
}

function buildExtrasLines(extrasSelection: ExtrasSelectionRecord[] | undefined): BookingLine[] {
  if (!extrasSelection || !Array.isArray(extrasSelection)) {
    return [];
  }

  return extrasSelection.map((extra) => {
    const name = extra.name || extra.extra_name || 'Extra';
    const quantity = extra.quantity || 1;
    const unitPrice = extra.unit_price || extra.price_per_person || 0;
    const total = extra.total_price || quantity * unitPrice;

    return { description: name, quantity, unitPrice, total };
  });
}

export function generateBookingLines(
  pilgrims: BookingPilgrimRecord[] | undefined,
  roomSelection: RoomSelectionRecord[] | undefined,
  extrasSelection: ExtrasSelectionRecord[] | undefined,
): BookingLine[] {
  if (!pilgrims || pilgrims.length === 0) {
    return [];
  }

  const { grouped, babyCount } = groupPilgrimsByTypeAndRoom(pilgrims);
  const lines = buildPilgrimLines(grouped, roomSelection);

  if (babyCount > 0) {
    lines.push(buildBabyLine(babyCount));
  }

  lines.push(...buildExtrasLines(extrasSelection));

  return lines;
}
