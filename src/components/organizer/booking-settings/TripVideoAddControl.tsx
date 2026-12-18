'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Video } from 'lucide-react';

import { normalisedVideoUrl } from '@/lib/booking-settings/trip-video';

// Card #757: the "Add video" button of the cover photos block. It opens a small form for the one
// YouTube link of the trip; a link that is not a YouTube link adds nothing and shows the message.

interface TripVideoAddControlProps {
  /** The trip has a video already (one per trip), or photos are uploading. */
  disabled: boolean;
  /** Called with the normalised watch address. */
  onAdd: (watchUrl: string) => void;
}

const INPUT_ID = 'trip-video-url-input';
const PROBLEM_ID = 'trip-video-url-problem';
const BUTTON_CLASSES =
  'inline-flex items-center rounded px-4 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-500';

function VideoFormFields(props: {
  typed: string;
  hasProblem: boolean;
  onTyped: (typed: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { typed, hasProblem, onTyped, onConfirm, onClose } = props;
  const translate = useTranslations('trips.detail.bookingSettings');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        id={INPUT_ID}
        type="url"
        inputMode="url"
        dir="ltr"
        value={typed}
        onChange={(event) => onTyped(event.target.value)}
        placeholder={translate('videoPlaceholder')}
        aria-invalid={hasProblem}
        aria-describedby={hasProblem ? PROBLEM_ID : undefined}
        className="w-72 max-w-full rounded border border-gray-300 px-3 py-2 text-sm"
      />
      <button
        type="button"
        onClick={onConfirm}
        className={`${BUTTON_CLASSES} bg-yellow-400 text-gray-800 hover:bg-yellow-500`}
      >
        {translate('videoConfirm')}
      </button>
      <button
        type="button"
        onClick={onClose}
        className={`${BUTTON_CLASSES} border border-gray-300 bg-white text-gray-700 hover:bg-gray-50`}
      >
        {translate('videoCancel')}
      </button>
    </div>
  );
}

function VideoForm({ onAdd, onClose }: { onAdd: (url: string) => void; onClose: () => void }) {
  const translate = useTranslations('trips.detail.bookingSettings');
  const [typed, setTyped] = useState('');
  const [hasProblem, setHasProblem] = useState(false);
  const confirm = () => {
    const watchUrl = normalisedVideoUrl(typed);
    if (!watchUrl) {
      setHasProblem(true);
      return;
    }
    onAdd(watchUrl);
    onClose();
  };
  return (
    <div className="space-y-1">
      <label htmlFor={INPUT_ID} className="block text-sm font-medium text-gray-700">
        {translate('videoLinkLabel')}
      </label>
      <VideoFormFields
        typed={typed}
        hasProblem={hasProblem}
        onTyped={(value) => {
          setTyped(value);
          setHasProblem(false);
        }}
        onConfirm={confirm}
        onClose={onClose}
      />
      {hasProblem && (
        <p id={PROBLEM_ID} role="alert" className="text-sm text-red-600">
          {translate('videoInvalid')}
        </p>
      )}
    </div>
  );
}

export default function TripVideoAddControl({ disabled, onAdd }: TripVideoAddControlProps) {
  const translate = useTranslations('trips.detail.bookingSettings');
  const [isOpen, setIsOpen] = useState(false);
  if (isOpen && !disabled) {
    return <VideoForm onAdd={onAdd} onClose={() => setIsOpen(false)} />;
  }
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => setIsOpen(true)}
      className={`${BUTTON_CLASSES} bg-yellow-400 text-gray-800 hover:bg-yellow-500`}
    >
      <Video className="me-2 h-4 w-4" aria-hidden="true" />
      {translate('addVideo')}
    </button>
  );
}
