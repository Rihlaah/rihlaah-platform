import { useTranslations } from 'next-intl';

import WhatsAppIcon from './WhatsAppIcon';

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)]';
// WhatsApp's own green (#25D366) gives white text a contrast of 1.98:1; this darker green gives 5.0:1
// (WCAG AA asks 4.5:1 for the "WhatsApp" label of the bar below 768 px).
const WHATSAPP_BUTTON = `${FOCUS} flex items-center justify-center bg-[#15803D] text-white shadow-lg`;

// The WhatsApp button fixed to the bottom of every Hajj page. Below 768 px: a full-width bar with a
// spacer, so the footer never hides behind it. From 768 px: a round bubble at the bottom end (right in
// Dutch and English, left in Arabic: justify-end follows the reading direction).
export default function FloatingWhatsApp({ whatsappHref }: { whatsappHref: string | null }) {
  const translate = useTranslations('hajj.public.shell');
  if (!whatsappHref) {
    return null;
  }
  const linkProps = {
    href: whatsappHref,
    target: '_blank',
    rel: 'noopener noreferrer',
    'aria-label': translate('whatsappLabel'),
    'data-hajj-event': 'whatsapp_click',
    'data-hajj-target': 'floating',
  };
  return (
    <>
      <div aria-hidden="true" className="h-[calc(5rem+env(safe-area-inset-bottom))] md:hidden" />
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--hajj-line)] bg-[var(--hajj-page)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] md:hidden">
        <a {...linkProps} className={`${WHATSAPP_BUTTON} h-12 w-full gap-2 rounded-[15px]`}>
          <WhatsAppIcon className="h-6 w-6" />
          <span className="font-medium">WhatsApp</span>
        </a>
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 hidden justify-end p-5 md:flex">
        <a
          {...linkProps}
          className={`${WHATSAPP_BUTTON} pointer-events-auto h-14 w-14 rounded-full`}
        >
          <WhatsAppIcon className="h-7 w-7" />
        </a>
      </div>
    </>
  );
}
