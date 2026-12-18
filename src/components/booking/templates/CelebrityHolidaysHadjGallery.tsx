'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';

import { youtubeEmbedUrl, youtubeIdOf } from '@/lib/booking-settings/trip-video';
import {
  galleryEntriesOf,
  type GalleryEntry,
  nextIndexOf,
  previousIndexOf,
  swipeDirectionOf,
} from '@/lib/utils/celebrity-gallery-rules';

import CelebrityHolidaysHadjGalleryThumbs from './CelebrityHolidaysHadjGalleryThumbs';

import type { PointerEvent as ReactPointerEvent } from 'react';

interface CelebrityHolidaysHadjGalleryProps {
  photos: string[];
  /** The trip's YouTube link; added as the last entry when it parses. */
  videoUrl: string | null;
}

function VideoFrame({ videoId }: { videoId: string }) {
  return (
    <div className="aspect-video w-full">
      <iframe
        title="Video van de reis"
        src={youtubeEmbedUrl(videoId)}
        allow="autoplay; encrypted-media"
        allowFullScreen
        className="block h-full w-full border-0"
      />
    </div>
  );
}

function GalleryEntryView({ entry }: { entry: GalleryEntry }) {
  if (entry.kind === 'video') {
    return <VideoFrame videoId={entry.videoId} />;
  }
  return (
    <Image
      src={entry.src}
      alt="Reisfoto"
      fill
      sizes="(max-width: 1024px) 100vw, 767px"
      draggable={false}
      className="object-cover"
      priority
    />
  );
}

/** Pointer-based swiping of the large photo: one entry at a time, and it loops. */
function useSwipe(onSwipe: (direction: -1 | 1) => void) {
  const startX = useRef<number | null>(null);
  return {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      startX.current = event.clientX;
    },
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => {
      const direction =
        startX.current === null ? 0 : swipeDirectionOf(event.clientX - startX.current);
      startX.current = null;
      if (direction !== 0) {
        onSwipe(direction);
      }
    },
    onPointerCancel: () => {
      startX.current = null;
    },
  };
}

// Large photo: 767x564 on the live theme (aspect 1.36), 30px radius; 7:4 with a 15px radius below
// its 768px breakpoint. The video frame replaces the photo and exists only while it is shown.
export default function CelebrityHolidaysHadjGallery({
  photos,
  videoUrl,
}: CelebrityHolidaysHadjGalleryProps) {
  const entries = galleryEntriesOf(photos, youtubeIdOf(videoUrl));
  const [activeIndex, setActiveIndex] = useState(0);
  const swipe = useSwipe((direction) =>
    setActiveIndex((current) =>
      direction === 1
        ? nextIndexOf(current, entries.length)
        : previousIndexOf(current, entries.length),
    ),
  );
  const activeEntry = entries[activeIndex];

  return (
    <div>
      <div
        data-testid="gallery-main"
        className="relative aspect-[7/4] touch-pan-y overflow-hidden rounded-[15px] select-none md:aspect-[767/564] md:rounded-[30px]"
        {...swipe}
      >
        {activeEntry && <GalleryEntryView entry={activeEntry} />}
      </div>
      <CelebrityHolidaysHadjGalleryThumbs
        entries={entries}
        activeIndex={activeIndex}
        onSelect={setActiveIndex}
      />
    </div>
  );
}
