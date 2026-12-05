import { whatsappLink } from '@/lib/services/hajj/hajj-step-text';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)]';

// Sticky "Aanmelden voor Hadj 2027" + the WhatsApp bubble. Each one appears
// only when it has something to show (registration open / a number is set).
export default function StickyActions({ view }: { view: PublicHajjSeasonView }) {
  const bubbleHref = whatsappLink(view.season.whatsappNumber);
  const isOpen = view.registrationState === 'open';
  if (!isOpen && !bubbleHref) {
    return null;
  }
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-end justify-between gap-3 p-3 md:p-5">
      {isOpen ? (
        <a
          href={`${view.basePath}/aanmelden`}
          className={`${FOCUS} pointer-events-auto inline-flex min-h-12 items-center justify-center rounded-[15px] bg-[var(--hajj-accent)] px-5 py-3 text-base font-medium text-[var(--hajj-accent-text)] shadow-lg md:text-lg`}
        >
          Aanmelden voor {view.season.label}
        </a>
      ) : (
        <span />
      )}
      {bubbleHref && (
        <a
          href={bubbleHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Stuur ons een bericht via WhatsApp"
          className={`${FOCUS} pointer-events-auto flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg`}
        >
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden="true">
            <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.200Zm4.500-6.100c-.2-.1-1.500-.700-1.700-.800-.2-.1-.4-.1-.6.100l-.8 1c-.1.200-.3.200-.5.100a6.700 6.700 0 0 1-3.300-2.900c-.2-.4.200-.4.700-1.300.1-.2 0-.3 0-.5l-.8-1.800c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.300c-.2.300-.9.900-.9 2.200s.9 2.500 1 2.700c.1.200 1.800 2.800 4.400 3.900 1.600.7 2.300.8 3.100.6.500-.1 1.500-.600 1.700-1.200.2-.600.2-1.100.2-1.200-.1-.1-.3-.2-.5-.3Z" />
          </svg>
        </a>
      )}
    </div>
  );
}
