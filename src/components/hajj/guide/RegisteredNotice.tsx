import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';
import { HajjText } from '@/components/hajj/shell/HajjCopy';

// Card #683: shown above step 2 right after registering, so the visitor sees the registration
// went through while the guide moves on. Step 1 keeps the full confirmation.
export default function RegisteredNotice({ registrationNumber }: { registrationNumber: string }) {
  return (
    <p
      role="status"
      className="mb-4 rounded-xl bg-[var(--hajj-surface-deep)] px-4 py-3 text-[15px] text-[var(--hajj-ink)] [[data-hajj-skin=celebrity]_&]:rounded-[10px]"
    >
      <span className={HEADING_WEIGHT}>
        <HajjText formal="U bent aangemeld." informal="Je bent aangemeld." />
      </span>{' '}
      <HajjText formal="Uw aanmeldnummer is" informal="Je aanmeldnummer is" />{' '}
      <span className={HEADING_WEIGHT} data-ph-mask>
        {registrationNumber}
      </span>
      .{' '}
      <HajjText
        formal="U krijgt een bevestiging per e-mail."
        informal="Je ontvangt een bevestiging per e-mail."
      />
    </p>
  );
}
