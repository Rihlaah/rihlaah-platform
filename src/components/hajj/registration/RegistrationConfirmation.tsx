import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';
import { HajjText } from '@/components/hajj/shell/HajjCopy';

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
    <section aria-labelledby="hajj-registered-title" className={PANEL_CARD}>
      <h4
        id="hajj-registered-title"
        className={`text-[22px] leading-tight ${HEADING_WEIGHT} text-[var(--hajj-ink)] md:text-[26px]`}
      >
        <span aria-hidden="true">✓ </span>
        <HajjText formal="U bent aangemeld" informal="Je bent aangemeld" />
      </h4>
      <p className="mt-4 text-sm">
        <HajjText formal="Uw aanmeldnummer" informal="Je aanmeldnummer" />
      </p>
      <p
        className={`text-2xl ${HEADING_WEIGHT} tracking-wide text-[var(--hajj-ink)] md:text-3xl`}
        data-ph-mask
      >
        {registrationNumber}
      </p>
      <p className="mt-4">
        <HajjText
          formal="U krijgt een bevestiging per e-mail."
          informal="Je ontvangt een bevestiging per e-mail."
        />
      </p>
      <p className="mt-2">
        <HajjText
          formal={`${organizationName} vraagt u later per e-mail om de overige gegevens aan te vullen.`}
          informal={`Je krijgt later een e-mail van ${organizationName} om je overige gegevens aan te vullen.`}
        />
      </p>
    </section>
  );
}
