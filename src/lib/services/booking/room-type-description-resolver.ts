/**
 * Resolves the three description lines shown on a public booking room card.
 *
 * The organizer edits these lines per room row in the dashboard
 * (Reizen -> {trip} -> Kamertypes), so the room rows are the source of truth.
 * The JSON config chain (trip override -> org config -> org default template)
 * only fills in lines the organizer left blank.
 */

export interface RoomTypeDescriptionSource {
  description_1?: string | null;
  description_2?: string | null;
  description_3?: string | null;
}

export interface RoomTypeDescriptionConfig extends RoomTypeDescriptionSource {
  text_field_1?: string | null;
  text_field_2?: string | null;
  text_field_3?: string | null;
}

export interface RoomTypeDescriptions {
  description_1: string | null;
  description_2: string | null;
  description_3: string | null;
}

interface DescriptionLine {
  key: keyof RoomTypeDescriptionSource;
  configTextField: keyof RoomTypeDescriptionConfig;
}

const FIRST_LINE: DescriptionLine = { key: 'description_1', configTextField: 'text_field_1' };
const SECOND_LINE: DescriptionLine = { key: 'description_2', configTextField: 'text_field_2' };
const THIRD_LINE: DescriptionLine = { key: 'description_3', configTextField: 'text_field_3' };

function toNonBlank(value: string | null | undefined): string | null {
  return value && value.trim() ? value : null;
}

function findRoomLine(rooms: RoomTypeDescriptionSource[], line: DescriptionLine): string | null {
  for (const room of rooms) {
    const value = toNonBlank(room[line.key]);
    if (value) {
      return value;
    }
  }
  return null;
}

function findConfigLine(
  config: RoomTypeDescriptionConfig | undefined,
  line: DescriptionLine,
): string | null {
  return toNonBlank(config?.[line.configTextField]) ?? toNonBlank(config?.[line.key]);
}

function resolveLine(
  rooms: RoomTypeDescriptionSource[],
  config: RoomTypeDescriptionConfig | undefined,
  line: DescriptionLine,
): string | null {
  return findRoomLine(rooms, line) ?? findConfigLine(config, line);
}

export function resolveRoomTypeDescriptions(
  rooms: RoomTypeDescriptionSource[],
  config: RoomTypeDescriptionConfig | undefined,
): RoomTypeDescriptions {
  return {
    description_1: resolveLine(rooms, config, FIRST_LINE),
    description_2: resolveLine(rooms, config, SECOND_LINE),
    description_3: resolveLine(rooms, config, THIRD_LINE),
  };
}
