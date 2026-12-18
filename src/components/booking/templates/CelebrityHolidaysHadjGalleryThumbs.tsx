'use client';

import Image from 'next/image';

import { useGalleryThumbRow } from '@/hooks/useGalleryThumbRow';

import type { GalleryEntry } from '@/lib/utils/celebrity-gallery-rules';

// Live theme: three thumbnails 5px apart on a phone, three edge to edge on a tablet (767 px) and five
// 10px apart from 1024 px; the radius is 5px, 15px from 768 px. Only the active one is fully opaque.
const THUMB_WIDTH_CLASS = 'w-[calc((100%-10px)/3)] md:w-[calc(100%/3)] lg:w-[calc((100%-40px)/5)]';
const ROW_CLASS =
  'flex gap-[5px] overflow-x-auto md:gap-0 lg:gap-[10px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
const INACTIVE_OPACITY = 0.4;

function thumbLabelOf(entry: GalleryEntry, index: number): string {
  return entry.kind === 'video' ? 'Video' : `Foto ${index + 1}`;
}

function GalleryThumb({
  entry,
  index,
  isActive,
  onClick,
}: {
  entry: GalleryEntry;
  index: number;
  isActive: boolean;
  onClick: (index: number) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onClick(index)}
      aria-label={thumbLabelOf(entry, index)}
      aria-current={isActive ? 'true' : undefined}
      className={`relative aspect-square shrink-0 cursor-pointer overflow-hidden rounded-[5px] transition-opacity duration-500 ease-in-out focus-visible:outline-2 focus-visible:-outline-offset-2 md:rounded-[15px] ${THUMB_WIDTH_CLASS}`}
      style={{ opacity: isActive ? 1 : INACTIVE_OPACITY }}
    >
      <Image
        src={entry.thumbnailSrc}
        alt=""
        fill
        sizes="160px"
        draggable={false}
        className="object-cover"
      />
    </button>
  );
}

/** The free-scrolling thumbnail row: one thumbnail per entry, no arrows, no border. */
export default function CelebrityHolidaysHadjGalleryThumbs({
  entries,
  activeIndex,
  onSelect,
}: {
  entries: GalleryEntry[];
  activeIndex: number;
  onSelect: (index: number) => void;
}) {
  const { rowRef, scrollForClick, wasDragged, dragHandlers } = useGalleryThumbRow(
    entries.length,
    activeIndex,
  );
  const handleClick = (index: number) => {
    if (wasDragged()) {
      return;
    }
    scrollForClick(index);
    onSelect(index);
  };

  return (
    <div className="py-[10px]">
      <div ref={rowRef} data-testid="gallery-thumbs" className={ROW_CLASS} {...dragHandlers}>
        {entries.map((entry, index) => (
          <GalleryThumb
            key={`${entry.kind}-${index}`}
            entry={entry}
            index={index}
            isActive={index === activeIndex}
            onClick={handleClick}
          />
        ))}
      </div>
    </div>
  );
}
