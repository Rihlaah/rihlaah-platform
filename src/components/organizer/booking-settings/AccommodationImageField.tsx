'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import {
  type AccommodationImageOwner,
  type AccommodationImageSource,
  resolveAccommodationImage,
} from '@/lib/booking-settings/accommodation-image';
import { useAccommodationImageUpload } from '@/hooks/useAccommodationImageUpload';

import TripPhotoListEditor from './TripPhotoListEditor';

// Card #787: the image of one accommodation, or the organisation's default in the
// booking settings, with the trip cover photo's editor (one photo: upload, remove,
// and so replace). Without an own image the default shows, labelled as such.

interface AccommodationImageFieldProps {
  /** The image being edited or shown; null = none of its own. */
  ownUrl: string | null | undefined;
  /** The organisation's default; null = the standard image. */
  defaultUrl: string | null | undefined;
  isEditing: boolean;
  owner: AccommodationImageOwner | null;
  inputId: string;
  onChange: (url: string | null) => void;
  onError: (message: string | null) => void;
}

const MAX_IMAGES = 1;
const DEFAULT_LABEL_KEYS: Record<Exclude<AccommodationImageSource, 'own'>, string> = {
  organization: 'organizationDefault',
  standard: 'standardDefault',
};

function DefaultImage(props: { url: string; source: 'organization' | 'standard' }) {
  const translate = useTranslations('trips.detail.accommodationImage');
  return (
    <figure className="w-40 space-y-1">
      <Image
        src={props.url}
        alt={translate('alt')}
        width={160}
        height={100}
        className="h-24 w-40 rounded border border-gray-200 bg-white object-cover"
      />
      <figcaption className="text-xs text-gray-500">
        {translate(DEFAULT_LABEL_KEYS[props.source])}
      </figcaption>
    </figure>
  );
}

export default function AccommodationImageField(props: AccommodationImageFieldProps) {
  const { ownUrl, defaultUrl, isEditing, owner, inputId, onChange, onError } = props;
  const translate = useTranslations('trips.detail.accommodationImage');
  const upload = useAccommodationImageUpload({ owner, onUploaded: onChange, onError });
  const image = resolveAccommodationImage({ ownUrl, defaultUrl });
  return (
    <div className="space-y-2">
      {image.source === 'own' ? null : <DefaultImage url={image.url} source={image.source} />}
      <TripPhotoListEditor
        urls={image.source === 'own' ? [image.url] : []}
        max={MAX_IMAGES}
        isEditing={isEditing}
        busy={upload.busy}
        inputId={inputId}
        altText={translate('alt')}
        addLabel={translate('add')}
        hint={translate('hint')}
        onAddFiles={upload.addFiles}
        onRemove={() => onChange(null)}
        onMove={() => undefined}
      />
    </div>
  );
}
