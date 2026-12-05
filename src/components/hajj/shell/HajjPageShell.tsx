import { readCspNonce } from '@/lib/security/csp-nonce';
import { whatsappLink } from '@/lib/services/hajj/hajj-step-text';
import { themeToStyle } from '@/lib/utils/hajj-theme';
import OrgAnalytics from '@/components/booking/OrgAnalytics';

import { resolveHajjSkin, toTemplateOrg } from './HajjSkin';
import HajjViewTracker from './HajjViewTracker';
import StickyActions from './StickyActions';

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

  return (
    <div
      className={`flex min-h-screen flex-col overflow-x-clip ${skin.fontClassName}`}
      style={{
        ...themeToStyle(skin.theme),
        backgroundColor: 'var(--hajj-page)',
        color: 'var(--hajj-muted)',
      }}
    >
      <OrgAnalytics {...view.organization.analytics} nonce={nonce} />
      <HajjViewTracker seasonSlug={view.season.slug} isPreview={view.isPreview} />
      {view.isPreview && <PreviewBanner />}
      <skin.Header org={org} />
      <div className="flex-1">{children}</div>
      <skin.Footer org={org} />
      <div aria-hidden="true" className="h-[calc(5rem+env(safe-area-inset-bottom))] md:hidden" />
      <StickyActions
        registerHref={view.registrationState === 'open' ? `${view.basePath}/aanmelden` : null}
        registerLabel={`Aanmelden voor ${view.season.label}`}
        whatsappHref={whatsappLink(view.season.whatsappNumber)}
      />
    </div>
  );
}

function PreviewBanner() {
  return (
    <div
      role="status"
      className="px-4 py-2 text-center text-sm font-medium"
      style={{ backgroundColor: 'var(--hajj-ink)', color: 'var(--hajj-page)' }}
    >
      Voorbeeld: dit seizoen is nog niet gepubliceerd. Alleen u en uw collega’s zien deze pagina.
    </div>
  );
}
