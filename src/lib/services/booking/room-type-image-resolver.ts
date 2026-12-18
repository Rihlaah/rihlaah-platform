// One place that decides which photo a room type shows (card #757).
// Order of the configs: trip override, organisation config, organisation
// default room texts. The first NON-EMPTY image_url of a matching entry wins,
// so an entry without a photo never hides a photo set further down.

export interface RoomTypeImageConfig {
  name?: string | null;
  room_type?: string | null;
  image_url?: string | null;
}

type RoomTypeImageConfigList = readonly RoomTypeImageConfig[] | null | undefined;

function normalizeRoomTypeName(name: string | null | undefined): string {
  return (name ?? '').trim().toLowerCase();
}

function matchesRoomType(config: RoomTypeImageConfig, normalizedName: string): boolean {
  return (
    normalizeRoomTypeName(config.name) === normalizedName ||
    normalizeRoomTypeName(config.room_type) === normalizedName
  );
}

function usableImageUrl(config: RoomTypeImageConfig): string | null {
  const imageUrl = config.image_url?.trim();
  return imageUrl ? config.image_url! : null;
}

export function resolveRoomTypeImageUrl(
  roomTypeName: string | null | undefined,
  configsByPriority: readonly RoomTypeImageConfigList[],
): string | null {
  const normalizedName = normalizeRoomTypeName(roomTypeName);
  if (!normalizedName) {
    return null;
  }
  for (const configs of configsByPriority) {
    for (const config of Array.isArray(configs) ? configs : []) {
      const imageUrl = matchesRoomType(config, normalizedName) ? usableImageUrl(config) : null;
      if (imageUrl) {
        return imageUrl;
      }
    }
  }
  return null;
}
