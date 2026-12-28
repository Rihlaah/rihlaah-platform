'use client';

import { useCallback, useState } from 'react';

interface WebinarVideoProps {
  videoUrl: string;
  label: string;
}

// The browser's own player. Only the metadata loads until the visitor presses play.
export default function WebinarVideo({ videoUrl, label }: WebinarVideoProps) {
  const [hasFailed, setHasFailed] = useState(false);
  // The server-rendered player can fail before React listens to its error event.
  const detectEarlyFailure = useCallback((player: HTMLVideoElement | null) => {
    if (player?.error) {
      setHasFailed(true);
    }
  }, []);

  if (hasFailed) {
    return (
      <p
        role="alert"
        className="rounded-xl bg-[var(--hajj-surface)] p-5 text-[var(--hajj-ink)] md:p-6"
      >
        De video kan niet worden geladen. Vernieuw de pagina of probeer het later opnieuw.
      </p>
    );
  }
  return (
    <video
      ref={detectEarlyFailure}
      src={videoUrl}
      aria-label={label}
      controls
      playsInline
      preload="metadata"
      onError={() => setHasFailed(true)}
      className="aspect-video w-full rounded-xl bg-black"
    />
  );
}
