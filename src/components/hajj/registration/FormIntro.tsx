import { FIELD_BOX } from '@/lib/utils/hajj-registration-ui';

// The 36 px outline "i" of the booking page's notice: a 2 px ring in the skin's accent colour.
function InfoCircleIcon() {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      stroke="var(--hajj-accent)"
      strokeWidth="2"
      strokeLinecap="round"
      className="h-8 w-8 shrink-0 md:h-9 md:w-9"
      aria-hidden="true"
    >
      <circle cx="18" cy="18" r="16" />
      <line x1="18" y1="16" x2="18" y2="26" />
      <circle cx="18" cy="11" r="1.4" fill="var(--hajj-accent)" stroke="none" />
    </svg>
  );
}

/** The notice above the form: a cream box with a round "i", as on the booking page. */
export default function FormIntro() {
  return (
    <div className={`${FIELD_BOX} flex items-center gap-4 rounded-xl px-5 py-4 md:gap-6`}>
      <InfoCircleIcon />
      <p className="text-base leading-6 text-[var(--hajj-muted)]">
        Vul uw naam in zoals in uw paspoort. Alle vragen zijn verplicht, tenzij er optioneel staat.
      </p>
    </div>
  );
}
