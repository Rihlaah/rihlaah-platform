'use client';

import { useTranslations } from 'next-intl';

import {
  findVideoUrlProblem,
  readVideoUrl,
  withVideoDraft,
} from '@/lib/booking-settings/trip-video';

// Card #757: the YouTube link of a trip, kept in its dialog config as `video_url`. The text is
// stored as typed while editing; the dashboard checks and normalises it when the card is saved.

interface TripVideoUrlFieldProps {
  isEditing: boolean;
  /** The dialog config as saved. */
  savedConfig: unknown;
  /** The dialog config being edited. */
  editConfig: unknown;
  /** Changes the config being edited; the update gets the latest config. */
  onConfigChange: (update: (config: unknown) => unknown) => void;
}

const INPUT_ID = 'trip-video-url-input';
const PROBLEM_ID = 'trip-video-url-problem';

function typedLinkOf(config: unknown): string {
  const link = (config as { video_url?: unknown } | null | undefined)?.video_url;
  return typeof link === 'string' ? link : '';
}

function SavedVideoLink({ config }: { config: unknown }) {
  const translate = useTranslations('trips.detail.bookingSettings');
  const link = readVideoUrl(config);
  if (!link) {
    return <p className="text-sm text-gray-500">{translate('noVideo')}</p>;
  }
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      className="text-sm break-all text-blue-600 underline"
    >
      {link}
    </a>
  );
}

export default function TripVideoUrlField(props: TripVideoUrlFieldProps) {
  const { isEditing, savedConfig, editConfig, onConfigChange } = props;
  const translate = useTranslations('trips.detail.bookingSettings');
  const hasProblem = isEditing && findVideoUrlProblem(editConfig) !== null;

  return (
    <div className="mt-6 border-t border-gray-200 pt-4">
      <label htmlFor={INPUT_ID} className="mb-1 block text-sm font-medium text-gray-700">
        {translate('videoLabel')}
      </label>
      {isEditing ? (
        <>
          <input
            id={INPUT_ID}
            type="url"
            inputMode="url"
            dir="ltr"
            value={typedLinkOf(editConfig)}
            onChange={(event) => {
              const typed = event.target.value;
              onConfigChange((config) => withVideoDraft(config, typed));
            }}
            placeholder={translate('videoPlaceholder')}
            aria-invalid={hasProblem}
            aria-describedby={hasProblem ? PROBLEM_ID : undefined}
            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
          />
          {hasProblem ? (
            <p id={PROBLEM_ID} role="alert" className="mt-1 text-sm text-red-600">
              {translate('videoInvalid')}
            </p>
          ) : (
            <p className="mt-1 text-xs text-gray-500">{translate('videoHint')}</p>
          )}
        </>
      ) : (
        <SavedVideoLink config={savedConfig} />
      )}
    </div>
  );
}
