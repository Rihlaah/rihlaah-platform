import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import LocalDateTime from '@/components/time-zone/LocalDateTime';

import type {
  HajjGender,
  HajjRegistrationDetail,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-types';
import type { ReactNode } from 'react';

interface HajjRegistrationFactsProps {
  registration: HajjRegistrationDetail;
}

const GENDER_LABELS: Record<HajjGender, string> = { male: 'Man', female: 'Vrouw' };
const EMPTY = '-';

interface FactProps {
  label: string;
  value: string | number | ReactNode | null | undefined;
  /** Personal data: masked in session replays. */
  personal?: boolean;
}

function Fact({ label, value, personal }: FactProps) {
  return (
    <div>
      <dt className="text-sm text-gray-500">{label}</dt>
      <dd
        className="font-medium break-words text-gray-900"
        {...(personal ? { [POSTHOG_MASK_ATTRIBUTE]: '' } : {})}
      >
        {value === '' ? EMPTY : (value ?? EMPTY)}
      </dd>
    </div>
  );
}

function FactsCard({ title, children }: { title: string; children: React.ReactNode }) {
  const headingId = `hajj-${title.toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <section aria-labelledby={headingId} className="rounded-lg bg-white p-6 shadow">
      <h2 id={headingId} className="mb-4 text-xl font-semibold text-gray-900">
        {title}
      </h2>
      <dl className="grid gap-4 sm:grid-cols-2">{children}</dl>
    </section>
  );
}

function RegistrationFacts({ registration }: HajjRegistrationFactsProps) {
  return (
    <FactsCard title="Aanmelding">
      <Fact label="Aanmeldnummer" value={registration.registrationNumber} />
      <Fact label="Seizoen" value={registration.season.name} />
      <Fact label="Aangemeld op" value={<LocalDateTime value={registration.createdAt} />} />
      <Fact label="Aantal medereizigers" value={registration.companionCount} />
    </FactsCard>
  );
}

function MainBookerFacts({ registration }: HajjRegistrationFactsProps) {
  const main = registration.mainBooker;
  const person = main ?? registration.contact;
  return (
    <FactsCard title="Hoofdboeker">
      <Fact label="Voornaam" value={person.firstName} personal />
      <Fact label="Achternaam" value={person.lastName} personal />
      <Fact label="Geslacht" value={main?.gender ? GENDER_LABELS[main.gender] : null} personal />
      <Fact label="E-mail" value={person.email} personal />
      <Fact label="Telefoon" value={person.phone} personal />
      <Fact label="Paspoortnummer" value={main?.passportNumber} personal />
    </FactsCard>
  );
}

/** Registration and main booker. Without a main booker row the contact details stand in. */
export default function HajjRegistrationFacts({ registration }: HajjRegistrationFactsProps) {
  return (
    <>
      <RegistrationFacts registration={registration} />
      <MainBookerFacts registration={registration} />
    </>
  );
}
