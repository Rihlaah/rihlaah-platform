'use client';

import { usePathname } from 'next/navigation';

import { REGISTER_STEP_KEY } from '@/lib/services/hajj/guide-state';
import { HERO_ACTIONS_ID } from '@/lib/utils/hajj-landing-styles';
import { useHasScrolledPastElement } from '@/hooks/useHasScrolledPastElement';
import { useOpenGuideStep } from '@/hooks/useOpenGuideStep';
import { useRegisteredOnDevice } from '@/hooks/useRegisteredOnDevice';

import WhatsAppIcon from './WhatsAppIcon';

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)]';
const REGISTER_BUTTON = `${FOCUS} inline-flex min-h-12 items-center justify-center rounded-[15px] bg-[var(--hajj-accent)] px-5 py-3 text-base font-medium text-[var(--hajj-accent-text)]`;
const WHATSAPP_BUTTON = `${FOCUS} flex shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg`;

interface StickyActionsProps {
  registerHref: string | null;
  registerLabel: string;
  whatsappHref: string | null;
}

interface StickyActionsSeason {
  orgSlug: string;
  seasonSlug: string;
}

// Below 768 px: a full-width bar fixed to the bottom with the register button and a
// WhatsApp icon, plus a spacer so the footer never hides behind it. From 768 px: the
// round WhatsApp bubble bottom right, with the pill (only after the hero buttons scrolled
// away, because it duplicates the hero button) directly left of it. The register button is gone
// once this device registered, and while guide step 1 (the form itself) is open; the WhatsApp
// button stays.
function useShowsRegisterButton(season: StickyActionsSeason): boolean {
  const isRegistered = useRegisteredOnDevice(season.orgSlug, season.seasonSlug);
  const openStepKey = useOpenGuideStep();
  // The season page (…/<season>, also on a custom domain) holds the guide; it opens on step 1
  // until the guide has restored its progress.
  const isGuidePage = usePathname().replace(/\/$/, '').endsWith(`/${season.seasonSlug}`);
  const isFormOpen = isGuidePage && (openStepKey ?? REGISTER_STEP_KEY) === REGISTER_STEP_KEY;
  return !isRegistered && !isFormOpen;
}

export default function StickyActions({
  orgSlug,
  seasonSlug,
  ...props
}: StickyActionsProps & StickyActionsSeason) {
  const pastHeroActions = useHasScrolledPastElement(HERO_ACTIONS_ID);
  const showsRegister = useShowsRegisterButton({ orgSlug, seasonSlug });
  const registerHref = showsRegister ? props.registerHref : null;
  if (!registerHref && !props.whatsappHref) {
    return null;
  }
  return (
    <>
      <MobileBar {...props} registerHref={registerHref} />
      <DesktopActions {...props} registerHref={registerHref} showPill={pastHeroActions} />
    </>
  );
}

function MobileBar({ registerHref, registerLabel, whatsappHref }: StickyActionsProps) {
  return (
    <>
      <div aria-hidden="true" className="h-[calc(5rem+env(safe-area-inset-bottom))] md:hidden" />
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-[var(--hajj-line)] bg-[var(--hajj-page)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] md:hidden">
        {registerHref && (
          <a href={registerHref} className={`${REGISTER_BUTTON} flex-1`}>
            {registerLabel}
          </a>
        )}
        {whatsappHref && (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Stuur ons een bericht via WhatsApp"
            className={`${WHATSAPP_BUTTON} ${registerHref ? 'h-12 w-12' : 'h-12 w-full gap-2 rounded-[15px]'}`}
          >
            <WhatsAppIcon className="h-6 w-6" />
            {!registerHref && <span className="font-medium">WhatsApp</span>}
          </a>
        )}
      </div>
    </>
  );
}

function DesktopActions(props: StickyActionsProps & { showPill: boolean }) {
  const { registerHref, registerLabel, whatsappHref, showPill } = props;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 hidden items-center justify-end gap-3 p-5 md:flex">
      {registerHref && showPill && (
        <a
          href={registerHref}
          className={`${REGISTER_BUTTON} pointer-events-auto text-lg shadow-lg`}
        >
          {registerLabel}
        </a>
      )}
      {whatsappHref && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Stuur ons een bericht via WhatsApp"
          className={`${WHATSAPP_BUTTON} pointer-events-auto h-14 w-14`}
        >
          <WhatsAppIcon className="h-7 w-7" />
        </a>
      )}
    </div>
  );
}
