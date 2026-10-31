import { CHH_CHECKOUT_CONTAINER, CHH_COLORS } from './CelebrityHolidaysHadjTheme';

const ALERT_BACKGROUND = '#FFEEED';
const ALERT_ACCENT = '#DC2626';

function AlertIcon() {
  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[18px] leading-none font-bold text-white"
      style={{ backgroundColor: ALERT_ACCENT }}
      aria-hidden="true"
    >
      !
    </span>
  );
}

// Full-width failed-payment alert (card #270 reference screenshot): light
// pink box, red left border, a red circle "!" icon and the explanation text.
export default function CelebrityHolidaysHadjCancelAlert() {
  return (
    <div className={`${CHH_CHECKOUT_CONTAINER} pt-16 md:pt-24`}>
      <div
        className="flex items-center gap-4 rounded-[10px] border-l-4 p-5 md:px-8 md:py-6"
        style={{ backgroundColor: ALERT_BACKGROUND, borderLeftColor: ALERT_ACCENT }}
        role="alert"
      >
        <AlertIcon />
        <p className="text-[16px] leading-[24px] font-medium" style={{ color: CHH_COLORS.dark }}>
          Je betaling is niet gelukt. Rond je bestelling af met een andere betaalmethode.
        </p>
      </div>
    </div>
  );
}
