// Saving the trip room types: a photo uploaded in the edit table must land in
// the trip's `roomtypes_config_override` entry of that room name, because that
// is what the booking page and the site API read (card #757). Only photos that
// changed during the edit are written, so an organisation default photo is
// not frozen into the trip on every save.

import type { RoomTypeImageConfig } from './room-type-image-resolver';

export interface RoomTypePhotoRow {
  room_type?: string | null;
  image_url?: string | null;
}

type RoomTypeConfigEntry = RoomTypeImageConfig & Record<string, unknown>;

function normalizeName(name: string | null | undefined): string {
  return (name ?? '').trim().toLowerCase();
}

function photoOf(row: RoomTypePhotoRow | undefined): string | null {
  return row?.image_url?.trim() ? row.image_url : null;
}

function findRowByName(rows: RoomTypePhotoRow[], name: string): RoomTypePhotoRow | undefined {
  return rows.find((row) => normalizeName(row.room_type) === name);
}

function entryMatches(entry: RoomTypeConfigEntry, name: string): boolean {
  return normalizeName(entry.name) === name || normalizeName(entry.room_type) === name;
}

function withPhoto(
  entries: RoomTypeConfigEntry[],
  roomTypeName: string,
  photo: string | null,
): RoomTypeConfigEntry[] {
  const name = normalizeName(roomTypeName);
  if (!entries.some((entry) => entryMatches(entry, name))) {
    return photo ? [...entries, { name: roomTypeName.trim(), image_url: photo }] : entries;
  }
  return entries.map((entry) =>
    entryMatches(entry, name) ? { ...entry, image_url: photo } : entry,
  );
}

export function applyChangedRoomPhotos<Entry extends RoomTypeConfigEntry>(
  config: Entry[],
  editedRows: RoomTypePhotoRow[],
  loadedRows: RoomTypePhotoRow[],
): Entry[] {
  let result: RoomTypeConfigEntry[] = config;
  for (const row of editedRows) {
    const name = normalizeName(row.room_type);
    const photo = photoOf(row);
    const loadedPhoto = photoOf(findRowByName(loadedRows, name));
    if (name && photo !== loadedPhoto) {
      result = withPhoto(result, row.room_type!, photo);
    }
  }
  return result as Entry[];
}
