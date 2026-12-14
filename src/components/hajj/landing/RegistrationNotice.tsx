import { useLocale, useTranslations } from 'next-intl';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { toEnabledLocale } from '@/lib/i18n/locale-registry';
import { formatSeasonTimestampDate } from '@/lib/services/hajj/hajj-season-dates';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';
import { HajjText } from '@/components/hajj/shell/HajjCopy';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// Shown instead of the "Aanmelden" tile and buttons while registration is not open.
export default function RegistrationNotice({ view }: { view: PublicHajjSeasonView }) {
  const translate = useTranslations('hajj.public.landing');
  const locale = toEnabledLocale(useLocale());
  if (view.registrationState === 'open') {
    return null;
  }
  const { organization, season } = view;
  const isClosed = view.registrationState === 'closed';
  const title = isClosed
    ? translate('closedTitle')
    : translate('opensTitle', {
        date: formatSeasonTimestampDate(season.registrationOpensAt ?? '', locale),
      });
  return (
    <div
      role="status"
      className="mt-[30px] rounded-xl bg-[var(--hajj-surface-deep)] p-6 md:mt-11 [[data-hajj-skin=celebrity]_&]:rounded-[10px] [[data-hajj-skin=celebrity]_&]:p-5 md:[[data-hajj-skin=celebrity]_&]:p-[25px]"
    >
      <p className={`text-lg ${HEADING_WEIGHT} text-[var(--hajj-ink)] md:text-xl`}>{title}</p>
      <p className="mt-1">
        <HajjText
          id={isClosed ? 'landing.closedHelp' : 'landing.notOpenHelp'}
          values={{ name: isolateLeftToRight(organization.name, locale) }}
        />
      </p>
      {isClosed && <ContactLines email={organization.email} phone={organization.phone} />}
    </div>
  );
}

function ContactLines({ email, phone }: { email: string | null; phone: string | null }) {
  if (!email && !phone) {
    return null;
  }
  return (
    <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1 font-medium text-[var(--hajj-ink)]">
      {email && (
        <a className="underline" dir="ltr" href={`mailto:${email}`}>
          {email}
        </a>
      )}
      {phone && (
        <a className="underline" dir="ltr" href={`tel:${phone.replace(/\s/g, '')}`}>
          {phone}
        </a>
      )}
    </p>
  );
}
