import { formatDutchTimestampDate } from '@/lib/services/hajj/hajj-season-dates';
import {
  type HajjRouteParams,
  requirePublicHajjSeason,
} from '@/lib/services/hajj/require-public-season';
import { toHajjWizardConfig } from '@/lib/services/hajj-registration-form/wizard-config';
import { PAGE_CONTAINER } from '@/lib/utils/hajj-landing-styles';
import HajjRegistrationWizard from '@/components/hajj/registration/HajjRegistrationWizard';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';
import type { Metadata } from 'next';

interface HajjRegisterPageProps {
  params: Promise<HajjRouteParams>;
}

export const metadata: Metadata = {
  title: 'Aanmelden voor de hadj',
  robots: { index: false, follow: false },
};

// Card #683: the pre-registration wizard. Outside the registration window the page explains why
// (not yet open / closed, with the contact details) and links back to the guide.
export default async function HajjRegisterPage({ params }: HajjRegisterPageProps) {
  const view = await requirePublicHajjSeason(params);
  const { season } = view;
  return (
    <main className={`${PAGE_CONTAINER} max-w-[900px] py-10 md:py-14`}>
      <a href={view.basePath} className="text-sm font-medium text-[var(--hajj-ink)] underline">
        ← Terug naar de uitleg
      </a>
      <h1 className="mt-4 text-[32px] leading-tight font-bold text-[var(--hajj-ink)] md:text-5xl">
        Aanmelden voor {season.label}
      </h1>
      <p className="mt-3 mb-8 max-w-[640px] text-base leading-relaxed md:text-lg">
        Meld u en uw reisgenoten in één keer aan bij {view.organization.name}. Aanmelden is gratis
        en verplicht u tot niets. Het duurt ongeveer 10 minuten per persoon.
      </p>
      {view.registrationState === 'open' ? (
        <HajjRegistrationWizard config={toHajjWizardConfig(view)} />
      ) : (
        <NotOpenNotice view={view} />
      )}
    </main>
  );
}

function NotOpenNotice({ view }: { view: PublicHajjSeasonView }) {
  const { organization, season } = view;
  const isClosed = view.registrationState === 'closed';
  const contacts = [organization.email, organization.phone].filter(Boolean);
  return (
    <div
      role="status"
      className="rounded-[20px] border border-[var(--hajj-line)] bg-white p-5 md:p-6"
    >
      <p className="text-lg font-bold text-[var(--hajj-ink)] md:text-xl">
        {isClosed
          ? 'De vooraanmelding is gesloten'
          : `De vooraanmelding opent op ${formatDutchTimestampDate(season.registrationOpensAt ?? '')}`}
      </p>
      <p className="mt-1 text-[15px] md:text-base">
        {isClosed
          ? `Heeft u een vraag? Neem contact op met ${organization.name}${contacts.length ? `: ${contacts.join(' · ')}` : '.'}`
          : 'In de uitleg kunt u de stappen alvast doorlopen en uw foto’s klaarmaken.'}
      </p>
    </div>
  );
}
