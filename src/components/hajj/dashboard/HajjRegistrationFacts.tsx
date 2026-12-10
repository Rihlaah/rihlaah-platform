import { formatDateTimeNumeric } from '@/lib/utils/date-time';

import type {
  HajjGender,
  HajjRegistrationDetail,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface HajjRegistrationFactsProps {
  registration: HajjRegistrationDetail;
}

const GENDER_LABELS: Record<HajjGender, string> = { male: 'Man', female: 'Vrouw' };
const EMPTY = '-';

function Fact({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div>
      <dt className="text-sm text-gray-500">{label}</dt>
      <dd className="font-medium break-words text-gray-900">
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
      <Fact label="Aangemeld op" value={formatDateTimeNumeric(registration.createdAt)} />
      <Fact
        label="Akkoord gegeven op"
        value={registration.consentAt ? formatDateTimeNumeric(registration.consentAt) : null}
      />
      <Fact label="Aantal medereizigers" value={registration.companionCount} />
    </FactsCard>
  );
}

function MainBookerFacts({ registration }: HajjRegistrationFactsProps) {
  const main = registration.mainBooker;
  const person = main ?? registration.contact;
  return (
    <FactsCard title="Hoofdboeker">
      <Fact label="Voornaam" value={person.firstName} />
      <Fact label="Achternaam" value={person.lastName} />
      <Fact label="Geslacht" value={main?.gender ? GENDER_LABELS[main.gender] : null} />
      <Fact label="E-mail" value={person.email} />
      <Fact label="Telefoon" value={person.phone} />
      <Fact label="Paspoortnummer" value={main?.passportNumber} />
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
