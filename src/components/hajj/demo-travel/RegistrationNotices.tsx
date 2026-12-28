// What stands in the place of the registration: closed or not open yet, the confirmation, and the
// WhatsApp buttons.

import { type HajjPhotoField, missingPhotosKey } from '@/lib/hajj-photo/unsent-photos';
import { PHOTO_STILL_MISSING } from '@/lib/services/hajj-demo-travel/photo-texts';

import { HajjIcon } from './HajjIcon';

import type { HajjGuideController } from '@/hooks/useHajjGuide';
import type { HajjPageData } from '@/lib/services/hajj-demo-travel/hajj-page-types';

const OPENING_DATE = new Intl.DateTimeFormat('nl-NL', {
  timeZone: 'Europe/Amsterdam',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function ContactLinks({ data }: { data: HajjPageData }) {
  return (
    <p className="h-state__links">
      {data.email && (
        <a className="h-a" href={`mailto:${data.email}`}>
          {data.email}
        </a>
      )}{' '}
      {data.phone && (
        <a className="h-a" href={`tel:${data.phone.replace(/[^\d+]/g, '')}`}>
          {data.phone}
        </a>
      )}
    </p>
  );
}

/** Nothing while the registration is open. */
export function StateNotice({ data }: { data: HajjPageData }) {
  if (data.state === 'open') {
    return null;
  }
  const isClosed = data.state === 'closed';
  const opensOn = data.opensAt ? OPENING_DATE.format(new Date(data.opensAt)) : null;
  const opensTitle = opensOn
    ? `De vooraanmelding opent op ${opensOn}`
    : 'De vooraanmelding is nog niet open';
  return (
    <div className="notice h-state" role="status">
      <HajjIcon name={isClosed ? 'info' : 'calendar'} />
      <div>
        <p>
          <strong>{isClosed ? 'De vooraanmelding is gesloten' : opensTitle}</strong>
        </p>
        <p>
          {isClosed
            ? 'Heb je een vraag? Neem contact met ons op.'
            : 'Je kunt de stappen hieronder alvast doorlopen.'}
        </p>
        {isClosed && <ContactLinks data={data} />}
      </div>
    </div>
  );
}

interface ConfirmationProps {
  number: string;
  /** The numbers sent from this device before this one. */
  earlier: string[];
  /** The photos that could not be uploaded with this registration. */
  missingPhotos?: HajjPhotoField[];
}

export function Confirmation({ number, earlier, missingPhotos }: ConfirmationProps) {
  const missing = missingPhotosKey(missingPhotos);
  return (
    <div className="h-ok" tabIndex={-1}>
      <span className="h-ok__icon">
        <HajjIcon name="check" />
      </span>
      <h4 className="h3">Je bent aangemeld</h4>
      <p className="h-ok__no">
        <span>Je aanmeldnummer</span>
        <strong>{number}</strong>
        {earlier.length > 0 && <span>{`Eerder aangemeld: ${earlier.join(', ')}`}</span>}
      </p>
      <p>
        Je krijgt een bevestiging per e-mail. Later vragen wij je per e-mail om de overige gegevens
        aan te vullen.
      </p>
      {missing && <p>{PHOTO_STILL_MISSING[missing]}</p>}
    </div>
  );
}

/** Opens an empty form for the next person; only while the registration is open. */
export function AnotherButton({ guide }: { guide: HajjGuideController }) {
  if (!guide.isOpen) {
    return null;
  }
  return (
    <button
      type="button"
      className="btn btn--secondary"
      onClick={() => void guide.openAnotherForm()}
    >
      <HajjIcon name="plus" />
      Nog iemand aanmelden
    </button>
  );
}

export function CommunityButton({ url, className }: { url: string | null; className: string }) {
  if (!url) {
    return null;
  }
  return (
    <a
      className={className}
      href={url}
      target="_blank"
      rel="noopener"
      data-hajj-event="community_link_click"
    >
      <HajjIcon name="wa" />
      <span>WhatsApp-community</span>
    </a>
  );
}
