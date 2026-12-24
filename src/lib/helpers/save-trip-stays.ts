import { standardHotels } from '@/lib/utils/upgrade-hotels';

/**
 * Card #801: saves the stays of a trip form. Deletes come first, so a refused delete writes
 * nothing; upgrade hotels go after their standard hotel and carry the hotel only.
 */

export interface StayFormRow {
  id: string;
  city?: string;
  hotel_name?: string;
  upgrade_of_id?: string | null;
}

export interface UpgradeHotelInput {
  upgrade_of_id: string;
  hotel_name: string;
  accommodation_id?: string | null;
}

export interface StayWriter<Row extends StayFormRow = StayFormRow> {
  remove: (id: string) => Promise<void>;
  /** Creates or updates a standard stay and resolves to its id. */
  saveStandard: (row: Row) => Promise<string>;
  createUpgrade: (hotel: UpgradeHotelInput) => Promise<void>;
  updateUpgrade: (id: string, hotel: Omit<UpgradeHotelInput, 'upgrade_of_id'>) => Promise<void>;
  /** The link to the hotel master data of a hotel in a city. */
  linkFor: (row: Row, city: string) => { accommodation_id?: string | null };
}

export class UpgradeHotelMissingError extends Error {
  constructor() {
    super('UPGRADE_HOTEL_MISSING');
    this.name = 'UpgradeHotelMissingError';
  }
}

interface SaveTripStaysInput<Row extends StayFormRow> {
  rows: Row[];
  deletedIds: string[];
  stored: StayFormRow[];
  writer: StayWriter<Row>;
}

/** Refuses the save before anything is written while a new upgrade row has no hotel. */
export function assertUpgradeHotelsChosen(rows: StayFormRow[]): void {
  if (rows.some((row) => row.upgrade_of_id && !row.hotel_name)) {
    throw new UpgradeHotelMissingError();
  }
}

const isNewRow = (row: StayFormRow) => row.id.startsWith('new-');

export async function deleteStays(
  deletedIds: string[],
  stored: StayFormRow[],
  remove: (id: string) => Promise<void>,
): Promise<void> {
  const isUpgrade = (id: string) => stored.some((row) => row.id === id && row.upgrade_of_id);
  const upgradesFirst = [...deletedIds].sort(
    (first, second) => Number(isUpgrade(second)) - Number(isUpgrade(first)),
  );
  for (const id of upgradesFirst) {
    await remove(id);
  }
}

async function saveUpgrade<Row extends StayFormRow>(
  row: Row,
  city: string,
  input: SaveTripStaysInput<Row> & { createdIds: Map<string, string> },
): Promise<void> {
  const { writer, stored, createdIds } = input;
  const hotel = { hotel_name: row.hotel_name ?? '', ...writer.linkFor(row, city) };
  if (isNewRow(row)) {
    const parent = row.upgrade_of_id as string;
    await writer.createUpgrade({ ...hotel, upgrade_of_id: createdIds.get(parent) ?? parent });
    return;
  }
  const before = stored.find((stay) => stay.id === row.id);
  if (before?.hotel_name !== row.hotel_name) {
    await writer.updateUpgrade(row.id, hotel);
  }
}

export async function saveTripStays<Row extends StayFormRow>(
  input: SaveTripStaysInput<Row>,
): Promise<void> {
  const rows = input.rows.filter((row) => !input.deletedIds.includes(row.id));
  const upgrades = rows.filter((row) => row.upgrade_of_id);
  assertUpgradeHotelsChosen(rows);

  await deleteStays(input.deletedIds, input.stored, input.writer.remove);

  const createdIds = new Map<string, string>();
  for (const row of standardHotels(rows)) {
    createdIds.set(row.id, await input.writer.saveStandard(row));
  }
  for (const row of upgrades) {
    const city = rows.find((stay) => stay.id === row.upgrade_of_id)?.city ?? row.city ?? '';
    await saveUpgrade(row, city, { ...input, createdIds });
  }
}
