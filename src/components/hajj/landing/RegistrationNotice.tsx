import { formatDutchTimestampDate } from '@/lib/services/hajj/hajj-season-dates';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// Shown instead of the "Aanmelden" tile and buttons while registration is not open.
export default function RegistrationNotice({ view }: { view: PublicHajjSeasonView }) {
  if (view.registrationState === 'open') {
    return null;
  }
  const { organization, season } = view;
  const isClosed = view.registrationState === 'closed';
  const title = isClosed
    ? 'De vooraanmelding is gesloten'
    : `De vooraanmelding opent op ${formatDutchTimestampDate(season.registrationOpensAt ?? '')}`;
  return (
    <div
      role="status"
      className="mt-[30px] rounded-[10px] bg-[var(--hajj-surface-deep)] p-5 md:mt-11 md:p-[25px]"
    >
      <p className={`text-lg ${HEADING_WEIGHT} text-[var(--hajj-ink)] md:text-xl`}>{title}</p>
      <p className="mt-1">
        {isClosed
          ? `Heeft u een vraag? Neem contact op met ${organization.name}.`
          : 'U kunt de stappen hieronder alvast doorlopen.'}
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
        <a className="underline" href={`mailto:${email}`}>
          {email}
        </a>
      )}
      {phone && (
        <a className="underline" href={`tel:${phone.replace(/\s/g, '')}`}>
          {phone}
        </a>
      )}
    </p>
  );
}
