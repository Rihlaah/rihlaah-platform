// The 36 px outline "i" of the booking page's notice: a 2 px ring in the skin's accent colour.
export default function HajjInfoIcon() {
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
