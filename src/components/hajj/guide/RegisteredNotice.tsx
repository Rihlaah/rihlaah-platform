import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';

// Card #683: shown above step 2 right after registering, so the visitor sees the registration
// went through while the guide moves on. Step 1 keeps the full confirmation.
export default function RegisteredNotice({ registrationNumber }: { registrationNumber: string }) {
  return (
    <p
      role="status"
      className="mb-4 rounded-xl bg-[var(--hajj-surface-deep)] px-4 py-3 text-[15px] text-[var(--hajj-ink)] [[data-hajj-skin=celebrity]_&]:rounded-[10px]"
    >
      <span className={HEADING_WEIGHT}>U bent aangemeld.</span> Uw aanmeldnummer is{' '}
      <span className={HEADING_WEIGHT}>{registrationNumber}</span>. U krijgt een bevestiging per
      e-mail.
    </p>
  );
}
