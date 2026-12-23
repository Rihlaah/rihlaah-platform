'use client';

import { useRef, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';

import { youtubeEmbedUrl, youtubeIdOf } from '@/lib/booking-settings/trip-video';
import {
  galleryEntriesOf,
  type GalleryEntry,
  isVideoFrameAllowed,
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

const WATCH_ON_YOUTUBE_LABEL = 'Bekijk de video op YouTube';

function subscribeToNothing(): () => void {
  return () => undefined;
}

function frameAllowedInThisBrowser(): boolean {
  return isVideoFrameAllowed({
    supportsCredentialless: 'credentialless' in HTMLIFrameElement.prototype,
    crossOriginIsolated: window.crossOriginIsolated === true,
  });
}

// The video entry only renders after a click, so the server snapshot is never shown.
function useVideoFrameAllowed(): boolean {
  return useSyncExternalStore(subscribeToNothing, frameAllowedInThisBrowser, () => true);
}

// The page is cross-origin isolated (COEP credentialless, next.config.ts): YouTube's embed does not opt
// in, so the frame must be an anonymous iframe. React 19.3 knows the attribute as a boolean and drops it
// for an empty string. It is spread because @types/react does not declare it.
const CREDENTIALLESS_ATTRIBUTE = { credentialless: true };

function VideoFrame({ videoId }: { videoId: string }) {
  return (
    <div className="aspect-video w-full">
      <iframe
        {...CREDENTIALLESS_ATTRIBUTE}
        title="Video van de reis"
        src={youtubeEmbedUrl(videoId)}
        allow="autoplay; encrypted-media"
        allowFullScreen
        className="block h-full w-full border-0"
      />
    </div>
  );
}

function VideoFallback({ videoId, thumbnailSrc }: { videoId: string; thumbnailSrc: string }) {
  return (
    <>
      <Image
        src={thumbnailSrc}
        alt="Reisfoto"
        fill
        sizes="(max-width: 1024px) 100vw, 767px"
        draggable={false}
        className="object-cover"
      />
      <a
        href={`https://www.youtube.com/watch?v=${videoId}`}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/75 px-5 py-3 text-base font-semibold whitespace-nowrap text-white"
      >
        {WATCH_ON_YOUTUBE_LABEL}
      </a>
    </>
  );
}

function VideoEntryView({ videoId, thumbnailSrc }: { videoId: string; thumbnailSrc: string }) {
  const frameAllowed = useVideoFrameAllowed();
  return frameAllowed ? (
    <VideoFrame videoId={videoId} />
  ) : (
    <VideoFallback videoId={videoId} thumbnailSrc={thumbnailSrc} />
  );
}

function GalleryEntryView({ entry }: { entry: GalleryEntry }) {
  if (entry.kind === 'video') {
    return <VideoEntryView videoId={entry.videoId} thumbnailSrc={entry.thumbnailSrc} />;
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
