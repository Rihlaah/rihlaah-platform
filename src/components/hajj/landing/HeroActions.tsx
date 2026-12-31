import { useTranslations } from 'next-intl';

import { Video } from 'lucide-react';

import { findWebinarPageUrl } from '@/lib/services/hajj/season-webinar-page';
import { REGISTER_ANCHOR } from '@/lib/utils/hajj-landing-styles';
import WhatsAppIcon from '@/components/hajj/shell/WhatsAppIcon';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 rounded-xl text-lg leading-6 font-bold transition-transform duration-200 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)] [[data-hajj-skin=celebrity]_&]:rounded-[15px] [[data-hajj-skin=celebrity]_&]:text-base [[data-hajj-skin=celebrity]_&]:leading-4 [[data-hajj-skin=celebrity]_&]:font-medium [[data-hajj-skin=celebrity]_&]:tracking-[0.01em] hover:[[data-hajj-skin=celebrity]_&]:-translate-y-0.5 hover:[[data-hajj-skin=celebrity]_&]:opacity-100 motion-reduce:[[data-hajj-skin=celebrity]_&]:transition-none motion-reduce:hover:[[data-hajj-skin=celebrity]_&]:translate-y-0 md:[[data-hajj-skin=celebrity]_&]:text-[18px] md:[[data-hajj-skin=celebrity]_&]:leading-[18px]';
const FILLED = `${BUTTON_BASE} bg-[var(--hajj-accent)] px-6 py-4 text-[var(--hajj-accent-text)] [[data-hajj-skin=celebrity]_&]:px-5 [[data-hajj-skin=celebrity]_&]:py-[15px] md:[[data-hajj-skin=celebrity]_&]:px-[25px]`;
const OUTLINED = `${BUTTON_BASE} border border-[var(--hajj-ink)] px-6 py-[15px] text-[var(--hajj-ink)] [[data-hajj-skin=celebrity]_&]:px-3 [[data-hajj-skin=celebrity]_&]:py-3.5 md:[[data-hajj-skin=celebrity]_&]:px-6`;

// The three buttons are wider than the Celebrity hero's 630 px text column; from 1440 px there is
// room beside it to keep them on one row.
const BUTTON_ROW =
  'mt-[30px] flex flex-wrap gap-[15px] md:mt-11 min-[1440px]:[[data-hajj-skin=celebrity]_&]:-mr-[90px]';

// Jumps to the packages overview further down the page.
function PackagesLink() {
  const translate = useTranslations('hajj.public.landing');
  return (
    <a
      href="#pakketten"
      className={OUTLINED}
      data-hajj-event="hero_click"
      data-hajj-target="packages"
    >
      {translate('packages')}
    </a>
  );
}

function CommunityLink({ url }: { url: string }) {
  const translate = useTranslations('hajj.public.landing');
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={OUTLINED}
      data-hajj-event="hero_click"
      data-hajj-target="community"
    >
      <WhatsAppIcon className="h-5 w-5" />
      {url.startsWith('https://whatsapp.com/channel/')
        ? translate('followChannel')
        : translate('community')}
    </a>
  );
}

// "Aanmelden" (opens guide step 1), the packages overview, the WhatsApp community and the recorded
// webinars; each hidden without its value.
export default function HeroActions({ view }: { view: PublicHajjSeasonView }) {
  const translate = useTranslations('hajj.public.landing');
  const canRegister = view.registrationState === 'open';
  const communityUrl = view.season.communityUrl;
  const webinarPageUrl = findWebinarPageUrl(view.organization.slug, view.season.slug);
  const hasPackages = Boolean(view.packages);
  if (!canRegister && !hasPackages && !communityUrl && !webinarPageUrl) {
    return null;
  }
  return (
    <div className={BUTTON_ROW}>
      {canRegister && (
        <a
          href={REGISTER_ANCHOR}
          className={FILLED}
          data-hajj-event="hero_click"
          data-hajj-target="register"
        >
          {translate('register')}
        </a>
      )}
      {hasPackages && <PackagesLink />}
      {communityUrl && <CommunityLink url={communityUrl} />}
      {webinarPageUrl && (
        <a
          href={webinarPageUrl}
          className={OUTLINED}
          data-hajj-event="hero_click"
          data-hajj-target="webinar"
        >
          <Video aria-hidden="true" className="h-5 w-5" />
          {translate('webinar')}
        </a>
      )}
    </div>
  );
}
