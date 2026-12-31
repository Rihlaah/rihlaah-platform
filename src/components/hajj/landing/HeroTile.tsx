'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';

import type { HajjHeroTileShape, HajjLandingPhoto } from '@/lib/types/hajj';

const FADE_MS = 1500;
const PHOTO_SIZES = '(min-width: 1024px) 274px, 168px';
// The fade-in of a new photo and the slow zoom of the visible one.
const TRANSITION = `opacity ${FADE_MS}ms ease-in-out, transform 20s linear`;

interface LayerProps {
  photo: HajjLandingPhoto;
  shape: HajjHeroTileShape;
  isMoving: boolean;
  // A start photo is there from the beginning; a later one fades in once it has loaded.
  isStart: boolean;
  onShown: () => void;
}

function PhotoLayer({ photo, shape, isMoving, isStart, onShown }: LayerProps) {
  const [isLoaded, setIsLoaded] = useState(isStart);
  const load = () => {
    if (!isStart) {
      setIsLoaded(true);
      onShown();
    }
  };
  return (
    <Image
      src={photo.src}
      alt={photo.alt}
      fill
      sizes={PHOTO_SIZES}
      loading="eager"
      onLoad={load}
      className="object-cover"
      style={{
        objectPosition: photo.position?.[shape],
        opacity: isLoaded ? 1 : 0,
        transform: isMoving && isLoaded ? 'scale(1.3)' : undefined,
        transition: isMoving ? TRANSITION : undefined,
      }}
    />
  );
}

/** One tile: the new photo lies over the old one until it has faded in. */
export default function HeroTile({
  photo,
  shape,
  isMoving,
  className,
}: {
  photo: HajjLandingPhoto;
  shape: HajjHeroTileShape;
  isMoving: boolean;
  className: string;
}) {
  const [layers, setLayers] = useState([photo]);
  const [startSrc] = useState(photo.src);
  const [shownSrc, setShownSrc] = useState(photo.src);
  if (layers[layers.length - 1]!.src !== photo.src) {
    setLayers([...layers.filter((layer) => layer.src !== photo.src), photo]);
  }

  // Once the new photo is in, the ones under it are dropped.
  useEffect(() => {
    const timer = window.setTimeout(
      () =>
        setLayers((current) => {
          const shown = current.findIndex((layer) => layer.src === shownSrc);
          return shown > 0 ? current.slice(shown) : current;
        }),
      FADE_MS + 100,
    );
    return () => window.clearTimeout(timer);
  }, [shownSrc]);

  return (
    <div className={`relative overflow-hidden rounded-[15px] md:rounded-[30px] ${className}`}>
      {layers.map((layer) => (
        <PhotoLayer
          key={layer.src}
          photo={layer}
          shape={shape}
          isMoving={isMoving}
          isStart={layer.src === startSrc && layers[0] === layer}
          onShown={() => setShownSrc(layer.src)}
        />
      ))}
    </div>
  );
}
