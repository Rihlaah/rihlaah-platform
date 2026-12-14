import { getTranslations } from 'next-intl/server';

import { readCspNonce } from '@/lib/security/csp-nonce';
import { whatsappLink } from '@/lib/services/hajj/hajj-step-text';
import { customBookingDomainHostFor } from '@/lib/utils/booking-domain-utils';
import { isCelebrityHajjTemplate } from '@/lib/utils/checkout-templates';
import { BODY_TEXT, SKIN_ATTRIBUTE } from '@/lib/utils/hajj-landing-styles';
import { themeToStyle } from '@/lib/utils/hajj-theme';
import OrgAnalytics from '@/components/booking/OrgAnalytics';

import FloatingWhatsApp from './FloatingWhatsApp';
import HajjClickTracker from './HajjClickTracker';
import { HajjCopyProvider } from './HajjCopy';
import { resolveHajjSkin, toTemplateOrg } from './HajjSkin';
import HajjViewTracker from './HajjViewTracker';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';
import type { ReactNode } from 'react';

interface HajjPageShellProps {
  view: PublicHajjSeasonView;
  children: ReactNode;
}

// Header + page + footer in the organization's skin (D12), plus the
// organization's own analytics. Every Hajj page renders inside it: the layout
// wraps all of them, so pages never mount a shell themselves.
export default async function HajjPageShell({ view, children }: HajjPageShellProps) {
  const skin = resolveHajjSkin(view.organization);
  const org = toTemplateOrg(view.organization);
  const nonce = await readCspNonce();
  const translate = await getTranslations('hajj.public.shell');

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
      <OrgAnalytics {...view.organization.analytics} nonce={nonce} />
      <HajjViewTracker
        orgSlug={view.organization.slug}
        seasonSlug={view.season.slug}
        isPreview={view.isPreview}
        websiteHost={customBookingDomainHostFor(view.organization.slug)}
      />
      <HajjClickTracker />
      {view.isPreview && <PreviewBanner text={translate('previewBanner')} />}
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
