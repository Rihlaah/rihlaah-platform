'use client';

import { useEffect, useRef } from 'react';

import { NUSUK_PASFOTO_RULES } from '@/lib/hajj-photo/nusuk-photo-rules';
import { MUTED } from '@/lib/hajj-photo/photo-tool-classes';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { TargetCropRect } from '@/lib/passport-photo/target-crop-geometry';

interface PasfotoLivePreviewProps {
  image: CanvasImageSource;
  rect: TargetCropRect;
}

/** The exact 480 x 640 result, drawn live while the crop changes (shown small). */
export default function PasfotoLivePreview({ image, rect }: PasfotoLivePreviewProps) {
  const copy = useHajjCopy();
  const locale = useAppLocale();
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) {
      return;
    }
    const { width, height } = NUSUK_PASFOTO_RULES;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, width, height);
  }, [image, rect]);
  return (
    <figure className="flex flex-col items-center gap-1">
      <canvas
        ref={canvas}
        width={NUSUK_PASFOTO_RULES.width}
        height={NUSUK_PASFOTO_RULES.height}
        className="h-40 w-30 rounded-md border border-[color:var(--hajj-line,#d1d5db)]"
        data-testid="pasfoto-live-preview"
        aria-label={copy('photo.crop.previewLabel')}
      />
      <figcaption className={`text-xs ${MUTED}`}>
        {copy('photo.crop.previewCaption', {
          size: isolateLeftToRight(
            `${NUSUK_PASFOTO_RULES.width} x ${NUSUK_PASFOTO_RULES.height}`,
            locale,
          ),
        })}
      </figcaption>
    </figure>
  );
}
