import { getTranslations } from 'next-intl/server';

import { readCspNonce } from '@/lib/security/csp-nonce';
import { ensureBookingDomainsLoaded } from '@/lib/services/booking/booking-domain-loader';
import { whatsappLink } from '@/lib/services/hajj/hajj-step-text';
import { customBookingDomainHostFor } from '@/lib/utils/booking-domain-utils';
import { isCelebrityHajjTemplate, isDemoTravelTemplate } from '@/lib/utils/checkout-templates';
import { BODY_TEXT, SKIN_ATTRIBUTE } from '@/lib/utils/hajj-landing-styles';
import { themeToStyle } from '@/lib/utils/hajj-theme';
import OrgAnalytics from '@/components/booking/OrgAnalytics';
import DemoTravelHajjShell from '@/components/hajj/demo-travel/DemoTravelHajjShell';

import FloatingWhatsApp from './FloatingWhatsApp';
import HajjClickTracker from './HajjClickTracker';
import { HajjCopyProvider } from './HajjCopy';
import { resolveHajjSkin, toTemplateOrg } from './HajjSkin';
import HajjViewTracker from './HajjViewTracker';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';
import type { ReactNode } from 'react';

interface HajjPageShellProps {
  view: PublicHajjSeasonView;
  // Card #768: a page behind a personal link gets the same frame without any analytics or tracker.
  isPrivate?: boolean;
  children: ReactNode;
}

// What every Hajj page has around it: the analytics and, for a draft, the preview banner.
async function HajjPageTrackers({ view }: { view: PublicHajjSeasonView }) {
  const nonce = await readCspNonce();
  const translate = await getTranslations('hajj.public.shell');
  await ensureBookingDomainsLoaded();
  return (
    <>
      <OrgAnalytics {...view.organization.analytics} nonce={nonce} />
      <HajjViewTracker
        orgSlug={view.organization.slug}
        seasonSlug={view.season.slug}
        isPreview={view.isPreview}
        websiteHost={customBookingDomainHostFor(view.organization.slug)}
      />
      <HajjClickTracker />
      {view.isPreview && <PreviewBanner text={translate('previewBanner')} />}
    </>
  );
}

// Header + page + footer in the organization's skin (D12), plus the
// organization's own analytics. Every Hajj page renders inside it: the season
// layout wraps its pages; the personal package page mounts the private variant.
export default function HajjPageShell({ view, isPrivate, children }: HajjPageShellProps) {
  if (isDemoTravelTemplate(view.organization.checkoutTemplate)) {
    return (
      <>
        {!isPrivate && <HajjPageTrackers view={view} />}
        <DemoTravelHajjShell organization={view.organization}>{children}</DemoTravelHajjShell>
      </>
    );
  }
  return (
    <SkinnedHajjShell view={view} isPrivate={isPrivate}>
      {children}
    </SkinnedHajjShell>
  );
}

function SkinnedHajjShell({ view, isPrivate, children }: HajjPageShellProps) {
  const skin = resolveHajjSkin(view.organization);
  const org = toTemplateOrg(view.organization);
  return (
    <div
      {...{ [SKIN_ATTRIBUTE]: skin.skinId }}
      className={`flex min-h-screen flex-col overflow-x-clip ${skin.fontClassName}`}
      style={{
        ...themeToStyle(skin.theme),
        backgroundColor: 'var(--hajj-page)',
        color: 'var(--hajj-muted)',
      }}
    >
      {!isPrivate && <HajjPageTrackers view={view} />}
      <skin.Header org={org} />
      <div className={`flex-1 ${BODY_TEXT} ${skin.contentClassName}`}>
        <HajjCopyProvider informal={isCelebrityHajjTemplate(view.organization.checkoutTemplate)}>
          {children}
        </HajjCopyProvider>
      </div>
      <skin.Footer org={org} />
      <FloatingWhatsApp whatsappHref={whatsappLink(view.season.whatsappNumber)} />
    </div>
  );
}

function PreviewBanner({ text }: { text: string }) {
  return (
    <div
      role="status"
      className="px-4 py-2 text-center text-sm font-medium"
      style={{ backgroundColor: 'var(--hajj-ink)', color: 'var(--hajj-page)' }}
    >
      {text}
    </div>
  );
}
