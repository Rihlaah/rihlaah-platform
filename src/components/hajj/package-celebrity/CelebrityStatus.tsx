'use client';

import { formatCalendarDate } from '@/lib/i18n/format';
import { CH_ACTIONS } from '@/lib/utils/celebrity-package-styles';
import { INFO_BOX, PRIMARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import CelebrityCard, { CelebrityColumn } from './CelebrityCard';
import CelebrityNumber from './CelebrityNumber';

import type {
  HajjPackageConvertedView,
  HajjPackageOrganizationView,
} from '@/lib/services/hajj-package/package-types';

function ContactNotice({ organization }: { organization: HajjPackageOrganizationView }) {
  const copy = useHajjPackageCopy();
  const { email, phone } = organization;
  return (
    <div className={`${INFO_BOX} flex-col !gap-1`}>
      <p className="font-medium text-[var(--hajj-ink)]">{copy('celebrity.invalid.contact')}</p>
      <p>{copy('celebrity.invalid.help')}</p>
      <p className="flex flex-wrap gap-x-6 gap-y-1 font-medium text-[var(--hajj-ink)]">
        {email && (
          <a href={`mailto:${email}`} dir="ltr" className="underline">
            {email}
          </a>
        )}
        {phone && (
          <a href={`tel:${phone.replace(/\s/g, '')}`} dir="ltr" className="underline">
            {phone}
          </a>
        )}
      </p>
    </div>
  );
}

export function CelebrityInvalidLink(props: { organization: HajjPackageOrganizationView }) {
  const copy = useHajjPackageCopy();
  return (
    <CelebrityColumn>
      <CelebrityCard level="h1" title={copy('invalid.title')}>
        <p>{copy('invalid.body')}</p>
      </CelebrityCard>
      <ContactNotice organization={props.organization} />
    </CelebrityColumn>
  );
}

export function CelebrityUnreachable({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  const copy = useHajjPackageCopy();
  return (
    <CelebrityColumn>
      <CelebrityCard level="h1" title={copy('unreachable.title')}>
        <p role="alert">{message || copy('unreachable.body')}</p>
        <div className={CH_ACTIONS}>
          <button type="button" className={PRIMARY_BUTTON} onClick={onRetry}>
            {copy('unreachable.retry')}
          </button>
        </div>
      </CelebrityCard>
    </CelebrityColumn>
  );
}

/** After the conversion the page only says which trip it became. */
export function CelebrityConverted({ view }: { view: HajjPackageConvertedView }) {
  const copy = useHajjPackageCopy();
  const locale = useAppLocale();
  const { trip } = view;
  const title = trip?.name
    ? copy('converted.title', { trip: trip.name })
    : copy('converted.titleWithoutTrip');
  return (
    <CelebrityColumn>
      <CelebrityCard level="h1" title={title} isDone>
        {trip?.start_date && trip.end_date && (
          <p>
            {copy('converted.dates', {
              start: formatCalendarDate(trip.start_date, locale),
              end: formatCalendarDate(trip.end_date, locale),
            })}
          </p>
        )}
        <CelebrityNumber number={view.registration_number} />
      </CelebrityCard>
    </CelebrityColumn>
  );
}
