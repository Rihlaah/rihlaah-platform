import { HERO_ACTIONS_ID, REGISTER_ANCHOR } from '@/lib/utils/hajj-landing-styles';
import WhatsAppIcon from '@/components/hajj/shell/WhatsAppIcon';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 rounded-[15px] text-base leading-4 font-medium tracking-[0.01em] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 md:text-[18px] md:leading-[18px]';
const FILLED = `${BUTTON_BASE} bg-[var(--hajj-accent)] px-5 py-[15px] text-[var(--hajj-accent-text)] md:px-[25px]`;
const OUTLINED = `${BUTTON_BASE} border border-[var(--hajj-ink)] px-3 py-3.5 text-[var(--hajj-ink)] md:px-6`;

// "Aanmelden" (opens guide step 1) and the WhatsApp community; each hidden without its value.
export default function HeroActions({ view }: { view: PublicHajjSeasonView }) {
  const canRegister = view.registrationState === 'open';
  const communityUrl = view.season.communityUrl;
  if (!canRegister && !communityUrl) {
    return null;
  }
  return (
    <div id={HERO_ACTIONS_ID} className="mt-[30px] flex flex-wrap gap-[15px] md:mt-11">
      {canRegister && (
        <a href={REGISTER_ANCHOR} className={FILLED}>
          Aanmelden
        </a>
      )}
      {communityUrl && (
        <a href={communityUrl} target="_blank" rel="noopener noreferrer" className={OUTLINED}>
          <WhatsAppIcon className="h-5 w-5" />
          WhatsApp-community
        </a>
      )}
    </div>
  );
}
