import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';

interface RegistrationConfirmationProps {
  registrationNumber: string;
  organizationName: string;
}

// Card #683: what guide step 1 shows once this device registered (also after a reload).
export default function RegistrationConfirmation({
  registrationNumber,
  organizationName,
}: RegistrationConfirmationProps) {
  return (
    <section
      aria-labelledby="hajj-registered-title"
      className="rounded-[10px] bg-[var(--hajj-surface-deep)] p-5 md:p-8"
    >
      <h4
        id="hajj-registered-title"
        className={`text-[22px] leading-tight ${HEADING_WEIGHT} text-[var(--hajj-ink)] md:text-[26px]`}
      >
        <span aria-hidden="true">✓ </span>U bent aangemeld
      </h4>
      <p className="mt-4 text-sm">Uw aanmeldnummer</p>
      <p className={`text-2xl ${HEADING_WEIGHT} tracking-wide text-[var(--hajj-ink)] md:text-3xl`}>
        {registrationNumber}
      </p>
      <p className="mt-4">U krijgt een bevestiging per e-mail.</p>
      <p className="mt-2">
        {organizationName} vraagt u later per e-mail om de overige gegevens aan te vullen.
      </p>
    </section>
  );
}
