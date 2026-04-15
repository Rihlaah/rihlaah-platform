import type { InvoiceLine } from '@/emails/InvoiceEmail';

interface BookingPilgrim {
  person_type_label: string | null;
  preferred_roomtype: string | null;
}

interface RoomSelectionItem {
  room_type_label: string;
  unit_price_per_person: number;
}

interface ExtraSelectionItem {
  name?: string;
  extra_name?: string;
  quantity?: number;
  unit_price?: number;
  price_per_person?: number;
  total_price?: number;
}

interface PilgrimGroup {
  count: number;
  personTypeLabel: string;
  roomType: string;
}

function isBabyPilgrim(personTypeLabel: string, roomType: string): boolean {
  if (roomType) {
    return false;
  }
  const label = personTypeLabel.toLowerCase();
  return label.includes('baby') || label.includes("baby's");
}

function groupPilgrimsByRoom(pilgrims: BookingPilgrim[]): {
  groups: Map<string, PilgrimGroup>;
  babyCount: number;
} {
  const groups = new Map<string, PilgrimGroup>();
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
    const existing = groups.get(key);

    if (existing) {
      existing.count++;
    } else {
      groups.set(key, { count: 1, personTypeLabel, roomType });
    }
  }

  return { groups, babyCount };
}

function singularizePersonType(label: string): string {
  if (label === 'Volwassenen') {
    return 'Volwassene';
  }
  if (label === 'Kinderen') {
    return 'Kind';
  }
  const DUTCH_PLURAL_SUFFIX_LENGTH = 2;
  if (label.endsWith('en')) {
    return label.slice(0, -DUTCH_PLURAL_SUFFIX_LENGTH);
  }
  return label;
}

function buildRoomLines(
  groups: Map<string, PilgrimGroup>,
  roomSelection: RoomSelectionItem[],
): InvoiceLine[] {
  const lines: InvoiceLine[] = [];

  groups.forEach((group) => {
    const room = roomSelection.find((roomItem) => roomItem.room_type_label === group.roomType);
    const unitPrice = room?.unit_price_per_person || 0;
    const displayType = singularizePersonType(group.personTypeLabel);

    lines.push({
      description: `${displayType} - ${group.roomType}`,
      quantity: group.count,
      unitPrice,
      total: group.count * unitPrice,
    });
  });

  return lines;
}

function buildBabyLine(babyCount: number): InvoiceLine {
  return {
    description: 'Baby (op kamer bij ouders)',
    quantity: babyCount,
    unitPrice: 0,
    total: 0,
  };
}

function buildExtrasLines(extras: ExtraSelectionItem[]): InvoiceLine[] {
  return extras.map((extra) => {
    const name = extra.name || extra.extra_name || 'Extra';
    const quantity = extra.quantity || 1;
    const unitPrice = extra.unit_price || extra.price_per_person || 0;
    const total = extra.total_price || quantity * unitPrice;
    return { description: name, quantity, unitPrice, total };
  });
}

interface GenerateInvoiceLinesInput {
  pilgrims: BookingPilgrim[];
  roomSelection: RoomSelectionItem[];
  extrasSelection: ExtraSelectionItem[];
}

export function generateInvoiceLines({
  pilgrims,
  roomSelection,
  extrasSelection,
}: GenerateInvoiceLinesInput): InvoiceLine[] {
  if (pilgrims.length === 0) {
    return [];
  }

  const { groups, babyCount } = groupPilgrimsByRoom(pilgrims);
  const lines = buildRoomLines(groups, roomSelection);

  if (babyCount > 0) {
    lines.push(buildBabyLine(babyCount));
  }

  lines.push(...buildExtrasLines(extrasSelection));
  return lines;
}
