'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { Play, Trash2 } from 'lucide-react';

import { youtubeThumbnailUrl } from '@/lib/booking-settings/trip-video';

// Card #757: the trip's video as the last tile of the cover photos row: YouTube's picture of it with a
// play badge and a "Video" label. It has no move buttons (the video is always last) and links nowhere.

interface TripVideoTileProps {
  videoId: string;
  /** Only while editing. */
  onRemove?: () => void;
  busy: boolean;
}

export default function TripVideoTile({ videoId, onRemove, busy }: TripVideoTileProps) {
  const translate = useTranslations('trips.detail.bookingSettings');
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  return (
    <li className="w-40 space-y-1">
      <div
        role="group"
        className="relative"
        title={watchUrl}
        aria-label={translate('videoTileAria', { url: watchUrl })}
      >
        {/* A plain remote picture: unoptimized, so it needs no image loader pattern. */}
        <Image
          src={youtubeThumbnailUrl(videoId)}
          alt={translate('videoTileLabel')}
          width={160}
          height={100}
          unoptimized
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-24 w-40 rounded border border-gray-200 bg-white object-cover"
        />
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="rounded-full bg-black/60 p-2 text-white">
            <Play className="h-5 w-5" />
          </span>
        </span>
        <span className="absolute start-1 top-1 rounded bg-yellow-400 px-1.5 py-0.5 text-xs text-gray-800">
          {translate('videoTileLabel')}
        </span>
      </div>
      {onRemove && (
        <div className="flex justify-center">
          <button
            type="button"
            className="rounded border border-gray-300 bg-white p-1 text-red-600 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={translate('removeVideo')}
            disabled={busy}
            onClick={onRemove}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </li>
  );
}
