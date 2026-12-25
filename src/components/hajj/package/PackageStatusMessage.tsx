'use client';

import { formatCalendarDate } from '@/lib/i18n/format';
import { PANEL_CARD, PRIMARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { HERO_TITLE } from '@/lib/utils/hajj-landing-styles';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import type {
  HajjPackageConvertedView,
  HajjPackageOrganizationView,
} from '@/lib/services/hajj-package/package-types';
import type { ReactNode } from 'react';

function MessageCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${PANEL_CARD} flex flex-col gap-3`}>
      <h1 className={HERO_TITLE}>{title}</h1>
      {children}
    </section>
  );
}

function Contact({ organization }: { organization: HajjPackageOrganizationView }) {
  const copy = useHajjPackageCopy();
  const links = [
    organization.email && { href: `mailto:${organization.email}`, text: organization.email },
    organization.phone && {
      href: `tel:${organization.phone.replace(/\s/g, '')}`,
      text: organization.phone,
    },
  ].filter((link) => !!link);
  return (
    <div>
      <p className="font-bold">{copy('contact.title', { organization: organization.name })}</p>
      <p className="flex flex-wrap gap-x-5 gap-y-1">
        {links.map((link) => (
          <a key={link.href} href={link.href} dir="ltr" className="underline">
            {link.text}
          </a>
        ))}
      </p>
    </div>
  );
}

export function InvalidLink({ organization }: { organization: HajjPackageOrganizationView }) {
  const copy = useHajjPackageCopy();
  return (
    <MessageCard title={copy('invalid.title')}>
      <p>{copy('invalid.body', { organization: organization.name })}</p>
      <Contact organization={organization} />
    </MessageCard>
  );
}

export function Unreachable({ message, onRetry }: { message: string; onRetry: () => void }) {
  const copy = useHajjPackageCopy();
  return (
    <MessageCard title={copy('unreachable.title')}>
      <p role="alert">{message || copy('unreachable.body')}</p>
      <button type="button" className={`${PRIMARY_BUTTON} self-start`} onClick={onRetry}>
        {copy('unreachable.retry')}
      </button>
    </MessageCard>
  );
}

/** After the conversion the page only says which trip it became. */
export function Converted({ view }: { view: HajjPackageConvertedView }) {
  const copy = useHajjPackageCopy();
  const locale = useAppLocale();
  const { trip } = view;
  const title = trip
    ? copy('converted.title', { trip: trip.name })
    : copy('converted.titleWithoutTrip');
  return (
    <MessageCard title={title}>
      {trip?.start_date && trip.end_date && (
        <p className="font-bold text-[var(--hajj-ink)]">
          {copy('converted.dates', {
            start: formatCalendarDate(trip.start_date, locale),
            end: formatCalendarDate(trip.end_date, locale),
          })}
        </p>
      )}
      <p>{copy('converted.body')}</p>
      <Contact organization={view.organization} />
    </MessageCard>
  );
}
