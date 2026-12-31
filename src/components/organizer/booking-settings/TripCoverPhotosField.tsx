'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import {
  MAX_COVER_PHOTOS,
  readCoverImageUrls,
  withCoverImageUrls,
} from '@/lib/booking-settings/trip-photo-lists';
import { useTripPhotoList } from '@/hooks/useTripPhotoList';

import { CoverVideoAdd, CoverVideoTile, hasCoverVideo } from './CoverVideoParts';
import TripPhotoListEditor from './TripPhotoListEditor';

import type { TripPhotoOwner } from '@/lib/booking-settings/trip-photo-upload';

// Card #757: the "Cover photos" of the trip information dialog. The photos live
// in the dialog's config as `header_image_urls`; the first one is also kept in
// the old single `header_image_url`, so everything that reads it keeps working.

interface TripCoverPhotosFieldProps {
  /** The trip, or the organisation when its defaults are edited. */
  owner: TripPhotoOwner | undefined;
  isEditing: boolean;
  /** The dialog config as saved (the trip's own, else the organisation's). */
  savedConfig: unknown;
  /** The dialog config being edited. */
  editConfig: unknown;
  /** The organisation's header image, shown while the trip has no cover photo. */
  fallbackUrl: string | null;
  /** Changes the config being edited; the update gets the latest config. */
  onConfigChange: (update: (config: unknown) => unknown) => void;
  onError: (message: string | null) => void;
  /** Called with the address of a photo the organizer took out of the list. */
  onPhotoRemoved?: (url: string) => void;
}

function FallbackCover({ url }: { url: string }) {
  const translate = useTranslations('trips.detail.bookingSettings');
  return (
    <Image
      src={url}
      alt={translate('coverPhoto')}
      width={300}
      height={150}
      className="mt-2 max-h-[150px] max-w-[300px] rounded border border-gray-200 bg-white object-cover p-2"
    />
  );
}

export default function TripCoverPhotosField(props: TripCoverPhotosFieldProps) {
  const { owner, isEditing, savedConfig, editConfig, fallbackUrl, onConfigChange } = props;
  const { onError, onPhotoRemoved } = props;
  const translate = useTranslations('trips.detail.bookingSettings');
  const urls = readCoverImageUrls(isEditing ? editConfig : savedConfig);
  const photos = useTripPhotoList({
    owner,
    kind: 'cover',
    urls,
    max: MAX_COVER_PHOTOS,
    onChange: (update) =>
      onConfigChange((config) => withCoverImageUrls(config, update(readCoverImageUrls(config)))),
    onError,
    onRemoved: onPhotoRemoved,
  });
  const video = {
    isEditing,
    busy: photos.busy,
    config: isEditing ? editConfig : savedConfig,
    onConfigChange,
  };
  const showsFallback = urls.length === 0 && Boolean(fallbackUrl);
  return (
    <div>
      <p className="mb-1 font-bold text-gray-800">{translate('coverPhotos')}</p>
      <TripPhotoListEditor
        urls={urls}
        max={MAX_COVER_PHOTOS}
        isEditing={isEditing}
        busy={photos.busy}
        inputId="trip-cover-photos-input"
        altText={translate('coverPhoto')}
        emptyText={showsFallback ? undefined : translate('noCoverPhoto')}
        addLabel={translate('addCoverPhotos')}
        hint={translate('coverPhotosHint', { max: MAX_COVER_PHOTOS })}
        markFirstAsMain
        onAddFiles={photos.addFiles}
        onRemove={photos.remove}
        onMove={photos.move}
        trailingTile={hasCoverVideo(video.config) ? <CoverVideoTile {...video} /> : undefined}
        footerAction={isEditing ? <CoverVideoAdd {...video} /> : undefined}
      />
      {isEditing && <p className="mt-1 text-xs text-gray-500">{translate('videoHint')}</p>}
      {showsFallback && fallbackUrl && <FallbackCover url={fallbackUrl} />}
    </div>
  );
}
