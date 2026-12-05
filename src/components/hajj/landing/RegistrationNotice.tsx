import { formatDutchTimestampDate } from '@/lib/services/hajj/hajj-season-dates';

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
      className="rounded-[20px] border border-[var(--hajj-line)] bg-white p-5 md:p-6"
    >
      <p className="text-lg font-bold text-[var(--hajj-ink)] md:text-xl">{title}</p>
      <p className="mt-1 text-[15px] md:text-base">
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
    <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[15px] font-medium text-[var(--hajj-ink)]">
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
