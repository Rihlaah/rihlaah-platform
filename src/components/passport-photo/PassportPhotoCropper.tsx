'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  cropRect,
  initialCrop,
  maxZoomFor,
  panCrop,
  zoomCrop,
} from '@/lib/passport-photo/crop-geometry';
import { encodePassportPhoto } from '@/lib/passport-photo/encode-passport-photo';
import {
  DUTCH_PASSPORT_PHOTO_MESSAGES,
  translatePassportPhotoMessage,
} from '@/lib/passport-photo/passport-photo-messages';

import PassportPhotoPreview from './PassportPhotoPreview';

import type { CropState } from '@/lib/passport-photo/crop-geometry';
import type { PassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';

const VIEWPORT_PX = 280;
const ZOOM_STEP = 0.01;

export interface PassportPhotoCropperProps {
  source: PassportPhotoSource;
  buttonColor: string;
  onUse: (photo: Blob) => void;
  onCancel: () => void;
}

interface DragState {
  pointerId: number;
  lastX: number;
  lastY: number;
}

function useCropDrag(
  source: PassportPhotoSource,
  setCrop: (update: (crop: CropState) => CropState) => void,
) {
  const drag = useRef<DragState | null>(null);
  const onPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY };
  }, []);
  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const current = drag.current;
      if (!current || current.pointerId !== event.pointerId) {
        return;
      }
      const delta = { dx: event.clientX - current.lastX, dy: event.clientY - current.lastY };
      drag.current = { ...current, lastX: event.clientX, lastY: event.clientY };
      setCrop((crop) => panCrop(source.dimensions, crop, { ...delta, viewportPx: VIEWPORT_PX }));
    },
    [setCrop, source.dimensions],
  );
  const onPointerUp = useCallback(() => {
    drag.current = null;
  }, []);
  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };
}

function imageStyle(source: PassportPhotoSource, crop: CropState): React.CSSProperties {
  const rect = cropRect(source.dimensions, crop);
  const scale = VIEWPORT_PX / rect.side;
  return {
    position: 'absolute',
    maxWidth: 'none',
    width: source.dimensions.width * scale,
    height: source.dimensions.height * scale,
    left: -rect.x * scale,
    top: -rect.y * scale,
  };
}

interface CropFrameProps {
  source: PassportPhotoSource;
  crop: CropState;
  setCrop: (update: (crop: CropState) => CropState) => void;
}

function CropFrame({ source, crop, setCrop }: CropFrameProps) {
  const translate = useTranslations('pilgrims.passportPhoto.cropper');
  const dragHandlers = useCropDrag(source, setCrop);
  return (
    <div
      className="relative cursor-move touch-none overflow-hidden rounded-lg bg-gray-100 select-none"
      style={{ width: VIEWPORT_PX, height: VIEWPORT_PX }}
      data-testid="passport-photo-crop-frame"
      {...dragHandlers}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL, never optimized */}
      <img
        src={source.objectUrl}
        alt={translate('imageAlt')}
        draggable={false}
        style={imageStyle(source, crop)}
      />
    </div>
  );
}

interface ZoomSliderProps {
  source: PassportPhotoSource;
  crop: CropState;
  setCrop: (update: (crop: CropState) => CropState) => void;
}

function ZoomSlider({ source, crop, setCrop }: ZoomSliderProps) {
  const translate = useTranslations('pilgrims.passportPhoto.cropper');
  return (
    <label className="flex w-full items-center gap-3 text-sm text-gray-700">
      <span>{translate('zoom')}</span>
      <input
        type="range"
        aria-label={translate('zoom')}
        min={1}
        max={maxZoomFor(source.dimensions)}
        step={ZOOM_STEP}
        value={crop.zoom}
        onChange={(event) => {
          const zoom = Number(event.target.value);
          setCrop((current) => zoomCrop(source.dimensions, current, zoom));
        }}
        className="flex-1"
      />
    </label>
  );
}

function usePreviewUrl(photo: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!photo) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(photo);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo]);
  return url;
}

function useCropper(source: PassportPhotoSource) {
  const [crop, setCrop] = useState<CropState>(() => initialCrop(source.dimensions));
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isEncoding, setIsEncoding] = useState(false);
  const encode = useCallback(async () => {
    setIsEncoding(true);
    setError(null);
    try {
      setPhoto(
        await encodePassportPhoto({
          source: source.image,
          rect: cropRect(source.dimensions, crop),
        }),
      );
    } catch {
      setError(DUTCH_PASSPORT_PHOTO_MESSAGES.doesNotFit);
    } finally {
      setIsEncoding(false);
    }
  }, [crop, source]);
  return { crop, setCrop, photo, setPhoto, error, isEncoding, encode };
}

/** Square crop with move (drag) and zoom, then a preview of the exact 200 x 200 result. */
export default function PassportPhotoCropper({
  source,
  buttonColor,
  onUse,
  onCancel,
}: PassportPhotoCropperProps) {
  const translate = useTranslations('pilgrims.passportPhoto.cropper');
  const translateMessage = useTranslations('pilgrims.passportPhoto.messages');
  const cropper = useCropper(source);
  const previewUrl = usePreviewUrl(cropper.photo);
  if (cropper.photo && previewUrl) {
    return (
      <PassportPhotoPreview
        photo={cropper.photo}
        previewUrl={previewUrl}
        buttonColor={buttonColor}
        onUse={() => onUse(cropper.photo as Blob)}
        onRecrop={() => cropper.setPhoto(null)}
      />
    );
  }
  return (
    <div
      className="ph-no-capture flex flex-col items-center gap-3"
      role="group"
      aria-label={translate('groupLabel')}
    >
      <p className="text-sm text-gray-600">{translate('instruction')}</p>
      <CropFrame source={source} crop={cropper.crop} setCrop={cropper.setCrop} />
      <ZoomSlider source={source} crop={cropper.crop} setCrop={cropper.setCrop} />
      {cropper.error && (
        <p className="text-sm text-red-600" role="alert">
          {translatePassportPhotoMessage(cropper.error, translateMessage)}
        </p>
      )}
      <CropperActions
        buttonColor={buttonColor}
        isEncoding={cropper.isEncoding}
        onCrop={cropper.encode}
        onCancel={onCancel}
      />
    </div>
  );
}

interface CropperActionsProps {
  buttonColor: string;
  isEncoding: boolean;
  onCrop: () => void;
  onCancel: () => void;
}

function CropperActions({ buttonColor, isEncoding, onCrop, onCancel }: CropperActionsProps) {
  const translate = useTranslations('pilgrims.passportPhoto.cropper');
  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={onCancel}
        className="rounded-lg border border-gray-300 px-4 py-2 text-sm"
      >
        {translate('chooseOther')}
      </button>
      <button
        type="button"
        onClick={onCrop}
        disabled={isEncoding}
        className="rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        style={{ backgroundColor: buttonColor }}
      >
        {isEncoding ? translate('busy') : translate('crop')}
      </button>
    </div>
  );
}
