'use client';

import { useHeroRotation } from '@/hooks/useHeroRotation';

import HeroTile from './HeroTile';

import type { HajjHeroTileShape, HajjLandingPhoto } from '@/lib/types/hajj';

const TILE_CLASSES: Record<HajjHeroTileShape, string> = {
  tall: 'aspect-[168/200] md:aspect-[274/360]',
  wide: 'aspect-[168/100] md:aspect-[274/200]',
  square: 'aspect-[168/150] md:aspect-[274/300]',
};

// Three tiles as on the "Over ons" hero: one tall on the left (pushed down), two stacked on the
// right. Phone: 168 px columns, 15 px gap; desktop: 274 px, 25 px. Further photos take turns on
// them.
export default function HeroPhotos({ photos }: { photos: readonly HajjLandingPhoto[] }) {
  const { slots, isMoving } = useHeroRotation(photos.length);
  const [tall, wide, square] = slots.map((index) => photos[index]);
  if (!tall || !wide || !square) {
    return null;
  }
  const tile = (shape: HajjHeroTileShape, photo: HajjLandingPhoto) => (
    <HeroTile photo={photo} shape={shape} isMoving={isMoving} className={TILE_CLASSES[shape]} />
  );
  return (
    <div className="mt-10 grid max-w-[573px] grid-cols-2 gap-x-[15px] md:gap-x-[25px] lg:col-start-1 lg:row-span-4 lg:row-start-1 lg:mt-0">
      <div className="mt-[20.8%] md:mt-[47.4%]">{tile('tall', tall)}</div>
      <div className="flex flex-col gap-[15px] md:gap-5">
        {tile('wide', wide)}
        {tile('square', square)}
      </div>
    </div>
  );
}
