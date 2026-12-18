'use client';

import { useTranslations } from 'next-intl';

import {
  MAX_GALLERY_PHOTOS,
  readGalleryImageUrls,
  withGalleryImageUrls,
} from '@/lib/booking-settings/trip-photo-lists';
import SectionTitle from '@/components/layout/SectionTitle';
import EditButton from '@/components/ui/EditButton';
import { useTripPhotoList } from '@/hooks/useTripPhotoList';

import TripPhotoListEditor from './TripPhotoListEditor';
import TripVideoUrlField from './TripVideoUrlField';

// Card #757: the "Gallery photos" card below the FAQ card of the trip booking
// settings. The photos live in the trip information dialog's config as
// `gallery_image_urls`; client sites show them in the trip page's photo gallery.

interface TripGalleryPhotosCardProps {
  tripId: string | undefined;
  isEditing: boolean;
  canEdit: boolean;
  isSaving: boolean;
  /** The dialog config as saved (the trip's own, else the organisation's). */
  savedConfig: unknown;
  /** The dialog config being edited. */
  editConfig: unknown;
  onStartEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  /** Changes the config being edited; the update gets the latest config. */
  onConfigChange: (update: (config: unknown) => unknown) => void;
  onError: (message: string | null) => void;
  /** Called with the address of a photo the organizer took out of the list. */
  onPhotoRemoved?: (url: string) => void;
}

function EditActions(props: { isSaving: boolean; onCancel: () => void; onSave: () => void }) {
  const translate = useTranslations('trips.detail');
  const translateCommon = useTranslations('common');
  return (
    <div className="flex space-x-2 rtl:space-x-reverse">
      <button
        type="button"
        onClick={props.onCancel}
        className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
      >
        {translate('cancelShort')}
      </button>
      <button
        type="button"
        onClick={props.onSave}
        disabled={props.isSaving}
        className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
      >
        {props.isSaving ? translateCommon('status.saving') : translateCommon('actions.save')}
      </button>
    </div>
  );
}

function CardHeader(props: TripGalleryPhotosCardProps) {
  const translate = useTranslations('trips.detail.bookingSettings');
  const { isEditing, canEdit } = props;
  return (
    <div className="mb-4 flex items-center justify-between">
      <div className="flex items-center space-x-3 rtl:space-x-reverse">
        <SectionTitle title={translate('sections.gallery')} />
        {!isEditing && canEdit && <EditButton onClick={props.onStartEdit} />}
      </div>
      {isEditing && (
        <EditActions isSaving={props.isSaving} onCancel={props.onCancel} onSave={props.onSave} />
      )}
    </div>
  );
}

export default function TripGalleryPhotosCard(props: TripGalleryPhotosCardProps) {
  const { tripId, isEditing, savedConfig, editConfig, onConfigChange } = props;
  const { onError, onPhotoRemoved } = props;
  const translate = useTranslations('trips.detail.bookingSettings');
  const urls = readGalleryImageUrls(isEditing ? editConfig : savedConfig);
  const photos = useTripPhotoList({
    tripId,
    kind: 'gallery',
    urls,
    max: MAX_GALLERY_PHOTOS,
    onChange: (update) =>
      onConfigChange((config) =>
        withGalleryImageUrls(config, update(readGalleryImageUrls(config))),
      ),
    onError,
    onRemoved: onPhotoRemoved,
  });
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <CardHeader {...props} />
      <TripPhotoListEditor
        urls={urls}
        max={MAX_GALLERY_PHOTOS}
        isEditing={isEditing}
        busy={photos.busy}
        inputId="trip-gallery-photos-input"
        altText={translate('galleryPhoto')}
        emptyText={translate('noGalleryPhotos')}
        addLabel={translate('addGalleryPhotos')}
        hint={translate('galleryPhotosHint', { max: MAX_GALLERY_PHOTOS })}
        onAddFiles={photos.addFiles}
        onRemove={photos.remove}
        onMove={photos.move}
      />
      <TripVideoUrlField
        isEditing={isEditing}
        savedConfig={savedConfig}
        editConfig={editConfig}
        onConfigChange={onConfigChange}
      />
    </div>
  );
}
