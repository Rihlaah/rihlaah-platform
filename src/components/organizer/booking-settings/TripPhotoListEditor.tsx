'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { ChevronLeft, ChevronRight, Trash2, Upload } from 'lucide-react';

import { TRIP_PHOTO_TYPES } from '@/lib/booking-settings/trip-photo-upload';

// Card #757: the photos of a trip (cover photos or gallery photos) as a list the
// organizer can add to (several files at once), remove from and reorder. In view
// mode it only shows the photos. It keeps no state: the parent owns the list.

interface TripPhotoListEditorProps {
  urls: string[];
  max: number;
  isEditing: boolean;
  /** Photos are uploading: every control is blocked until they are in the list. */
  busy: boolean;
  inputId: string;
  /** Alt text of a photo; its number is added. */
  altText: string;
  emptyText?: string;
  addLabel: string;
  hint: string;
  markFirstAsMain?: boolean;
  onAddFiles: (files: File[]) => void;
  onRemove: (index: number) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  /** A tile after the last photo (the trip's video). */
  trailingTile?: React.ReactNode;
  /** A control next to the add button (Add video). */
  footerAction?: React.ReactNode;
}

const ACCEPTED_TYPES = TRIP_PHOTO_TYPES.join(',');
const CONTROL_CLASSES =
  'rounded border border-gray-300 bg-white p-1 text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40';

function PhotoControls(props: {
  index: number;
  count: number;
  busy: boolean;
  onRemove: (index: number) => void;
  onMove: (index: number, direction: -1 | 1) => void;
}) {
  const { index, count, busy, onRemove, onMove } = props;
  const translate = useTranslations('trips.detail.bookingSettings');
  const values = { number: index + 1 };
  return (
    <div className="flex items-center justify-between gap-1">
      <button
        type="button"
        className={CONTROL_CLASSES}
        aria-label={translate('movePhotoEarlier', values)}
        disabled={busy || index === 0}
        onClick={() => onMove(index, -1)}
      >
        <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
      </button>
      <button
        type="button"
        className={`${CONTROL_CLASSES} text-red-600`}
        aria-label={translate('removePhoto', values)}
        disabled={busy}
        onClick={() => onRemove(index)}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        className={CONTROL_CLASSES}
        aria-label={translate('movePhotoLater', values)}
        disabled={busy || index === count - 1}
        onClick={() => onMove(index, 1)}
      >
        <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
      </button>
    </div>
  );
}

function PhotoTile(props: {
  url: string;
  index: number;
  altText: string;
  isMain: boolean;
  controls: React.ReactNode;
}) {
  const { url, index, altText, isMain, controls } = props;
  const translate = useTranslations('trips.detail.bookingSettings');
  return (
    <li className="w-40 space-y-1">
      <div className="relative">
        <Image
          src={url}
          alt={`${altText} ${index + 1}`}
          width={160}
          height={100}
          className="h-24 w-40 rounded border border-gray-200 bg-white object-cover"
        />
        {isMain && (
          <span className="absolute start-1 top-1 rounded bg-yellow-400 px-1.5 py-0.5 text-xs text-gray-800">
            {translate('mainPhoto')}
          </span>
        )}
      </div>
      {controls}
    </li>
  );
}

function AddPhotosControl(props: {
  inputId: string;
  label: string;
  disabled: boolean;
  busy: boolean;
  onAddFiles: (files: File[]) => void;
}) {
  const { inputId, label, disabled, busy, onAddFiles } = props;
  const translateUpload = useTranslations('trips.detail.upload');
  return (
    <div>
      <input
        id={inputId}
        type="file"
        multiple
        accept={ACCEPTED_TYPES}
        disabled={disabled}
        className="peer sr-only"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (files.length > 0) {
            onAddFiles(files);
          }
        }}
      />
      <label
        htmlFor={inputId}
        className={`inline-flex items-center rounded px-4 py-2 text-sm transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-yellow-600 ${
          disabled
            ? 'cursor-not-allowed bg-gray-300 text-gray-500'
            : 'cursor-pointer bg-yellow-400 text-gray-800 hover:bg-yellow-500'
        }`}
      >
        <Upload className="me-2 h-4 w-4" aria-hidden="true" />
        {label}
      </label>
      {busy && (
        <p role="status" className="mt-1 text-xs text-gray-600">
          {translateUpload('uploading')}
        </p>
      )}
    </div>
  );
}

function PhotoGrid(props: TripPhotoListEditorProps) {
  const { urls, isEditing, busy, altText, onRemove, onMove } = props;
  return (
    <ul className="flex flex-wrap gap-3">
      {urls.map((url, index) => (
        <PhotoTile
          key={`${url}-${index}`}
          url={url}
          index={index}
          altText={altText}
          isMain={Boolean(props.markFirstAsMain) && index === 0}
          controls={
            isEditing ? (
              <PhotoControls
                index={index}
                count={urls.length}
                busy={busy}
                onRemove={onRemove}
                onMove={onMove}
              />
            ) : null
          }
        />
      ))}
      {props.trailingTile}
    </ul>
  );
}

function EditFooter(props: TripPhotoListEditorProps) {
  const { urls, max, busy, inputId, addLabel, hint, onAddFiles } = props;
  const translate = useTranslations('trips.detail.bookingSettings');
  const isFull = urls.length >= max;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-start gap-2">
        <AddPhotosControl
          inputId={inputId}
          label={addLabel}
          disabled={busy || isFull}
          busy={busy}
          onAddFiles={onAddFiles}
        />
        {props.footerAction}
      </div>
      <p className="text-xs text-gray-500">{hint}</p>
      <p className="text-xs text-gray-500">
        {isFull
          ? translate('photoLimitReached', { max })
          : translate('photoCount', { count: urls.length, max })}
      </p>
    </div>
  );
}

export default function TripPhotoListEditor(props: TripPhotoListEditorProps) {
  const { urls, isEditing, emptyText, trailingTile } = props;
  return (
    <div className="space-y-3">
      {urls.length === 0 && !trailingTile && emptyText ? (
        <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">{emptyText}</p>
      ) : (
        <PhotoGrid {...props} />
      )}
      {isEditing && <EditFooter {...props} />}
    </div>
  );
}
