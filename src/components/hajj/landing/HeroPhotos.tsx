import Image from 'next/image';

import type { HajjLandingPhoto } from '@/lib/types/hajj';

const PHOTO_BASE = 'relative overflow-hidden rounded-[15px] md:rounded-[30px]';
const PHOTO_SIZES = '(min-width: 1024px) 274px, 168px';

function Photo({ photo, className }: { photo: HajjLandingPhoto; className: string }) {
  return (
    <div className={`${PHOTO_BASE} ${className}`}>
      <Image src={photo.src} alt={photo.alt} fill sizes={PHOTO_SIZES} className="object-cover" />
    </div>
  );
}

// Three photos as on the "Over ons" hero: one tall on the left (pushed down), two
// stacked on the right. Phone: 168 px columns, 15 px gap; desktop: 274 px, 25 px.
export default function HeroPhotos({ photos }: { photos: readonly HajjLandingPhoto[] }) {
  const [tall, top, bottom] = photos;
  if (!tall || !top || !bottom) {
    return null;
  }
  return (
    <div className="mt-10 grid max-w-[573px] grid-cols-2 gap-x-[15px] md:gap-x-[25px] lg:col-start-1 lg:row-span-4 lg:row-start-1 lg:mt-0">
      <div className="mt-[20.8%] md:mt-[47.4%]">
        <Photo photo={tall} className="aspect-[168/200] md:aspect-[274/360]" />
      </div>
      <div className="flex flex-col gap-[15px] md:gap-5">
        <Photo photo={top} className="aspect-[168/100] md:aspect-[274/200]" />
        <Photo photo={bottom} className="aspect-[168/150] md:aspect-[274/300]" />
      </div>
    </div>
  );
}
