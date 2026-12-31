// The order in which the hero photos change places, as on celebrityhajj.nl. Three tiles show a
// photo each and the other photos wait in a queue; every step one tile (tall, wide, square, tall,
// ...) takes the first waiting photo and its own photo joins the back of the queue.
export const HERO_TILE_COUNT = 3;

export interface HeroRotation {
  // The photo index shown on each tile.
  slots: number[];
  // The photo indexes that are not on a tile, the next one to appear first.
  queue: number[];
  step: number;
}

export function startRotation(photoCount: number): HeroRotation {
  const slots = Array.from({ length: HERO_TILE_COUNT }, (_, tile) => tile);
  const waiting = Math.max(photoCount - HERO_TILE_COUNT, 0);
  const queue = Array.from({ length: waiting }, (_, index) => HERO_TILE_COUNT + index);
  return { slots, queue, step: 0 };
}

export function nextRotation(state: HeroRotation) {
  const tile = state.step % HERO_TILE_COUNT;
  const outgoing = state.slots[tile] ?? 0;
  const [incoming = outgoing, ...rest] = state.queue;
  const slots = state.slots.map((photo, index) => (index === tile ? incoming : photo));
  const next: HeroRotation = { slots, queue: [...rest, outgoing], step: state.step + 1 };
  return { tile, incoming, outgoing, state: next };
}
