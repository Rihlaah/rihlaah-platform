'use client';

import { readVideoUrl, withVideoUrl, youtubeIdOf } from '@/lib/booking-settings/trip-video';

import TripVideoAddControl from './TripVideoAddControl';
import TripVideoTile from './TripVideoTile';

// Card #757: the video part of the cover photos block, kept in the trip's dialog config as `video_url`.
// The tile goes after the last photo; the add button sits next to "Add cover photos".

interface CoverVideoPartProps {
  isEditing: boolean;
  busy: boolean;
  /** The dialog config shown: the one being edited, or the saved one when viewing. */
  config: unknown;
  onConfigChange: (update: (config: unknown) => unknown) => void;
}

/** True when the config holds a usable video link. */
export function hasCoverVideo(config: unknown): boolean {
  return youtubeIdOf(readVideoUrl(config)) !== null;
}

/** The tile of the trip's video; null when it has none. */
export function CoverVideoTile(props: CoverVideoPartProps) {
  const { isEditing, busy, config, onConfigChange } = props;
  const videoId = youtubeIdOf(readVideoUrl(config));
  if (!videoId) {
    return null;
  }
  return (
    <TripVideoTile
      videoId={videoId}
      busy={busy}
      onRemove={
        isEditing ? () => onConfigChange((current) => withVideoUrl(current, '')) : undefined
      }
    />
  );
}

/** The Add video button; disabled once the trip has its one video. */
export function CoverVideoAdd(props: CoverVideoPartProps) {
  const { busy, config, onConfigChange } = props;
  return (
    <TripVideoAddControl
      disabled={busy || hasCoverVideo(config)}
      onAdd={(watchUrl) => onConfigChange((current) => withVideoUrl(current, watchUrl))}
    />
  );
}
