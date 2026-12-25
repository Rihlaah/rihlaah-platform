'use client';

import { useEffect } from 'react';

import posthog from 'posthog-js';

import { isPosthogActive } from '@/lib/observability/posthog/posthog-client';
import { POSTHOG_BLOCK_CLASS } from '@/lib/observability/posthog/posthog-options';
import { LANDING_PADDING, PAGE_CONTAINER } from '@/lib/utils/hajj-landing-styles';
import { type HajjTheme, themeToStyle } from '@/lib/utils/hajj-theme';
import { useHajjPackage } from '@/hooks/useHajjPackage';
import { PackageInformalContext, useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import PackageOpen from './PackageOpen';
import { Converted, InvalidLink, Unreachable } from './PackageStatusMessage';

import type { HajjPackageOrganizationView } from '@/lib/services/hajj-package/package-types';
import type { PackageFailure } from '@/lib/services/hajj-package/page/package-api-client';
import type { ReactNode } from 'react';

export interface HajjPackagePageProps {
  orgSlug: string;
  seasonSlug: string;
  organization: HajjPackageOrganizationView;
  isInformal: boolean;
  isDemoTravel: boolean;
}

// The Demo Travel shell has no --hajj-* colours; its own are mapped here. The cards of the shared
// form parts are white, so inside them the light colours are used in the dark theme too.
const DEMO_TRAVEL_THEME: HajjTheme = {
  '--hajj-accent': '#b8933f',
  '--hajj-accent-dark': '#765c27',
  '--hajj-accent-text': '#171b2e',
  '--hajj-ink': '#171b2e',
  '--hajj-ink-page': 'var(--ink)',
  '--hajj-band': '#171b2e',
  '--hajj-band-text': '#f6f1e8',
  '--hajj-muted': '#454d78',
  '--hajj-page': '#faf7f3',
  '--hajj-surface': '#f1ebe0',
  '--hajj-surface-deep': '#f6f1e8',
  '--hajj-line': 'rgb(23 27 46 / 0.14)',
  '--hajj-check-idle': '#e5e7eb',
};

/** A session replay that already runs is stopped; the page is left out of it in any case. */
function useNoSessionRecording() {
  useEffect(() => {
    if (isPosthogActive()) {
      posthog.stopSessionRecording();
    }
  }, []);
}

function Frame({ isDemoTravel, children }: { isDemoTravel: boolean; children: ReactNode }) {
  // The Demo Travel shell already has its own <main>.
  const Tag = isDemoTravel ? 'div' : 'main';
  return (
    <Tag
      className={`${POSTHOG_BLOCK_CLASS} ${PAGE_CONTAINER} ${LANDING_PADDING} ${isDemoTravel ? 'pt-8' : ''}`}
      style={
        isDemoTravel
          ? { ...themeToStyle(DEMO_TRAVEL_THEME), color: 'var(--hajj-ink)', colorScheme: 'light' }
          : undefined
      }
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-6">{children}</div>
    </Tag>
  );
}

/** The page shows another step than the registration is at: it is read again. */
const MOVED_ON = ['REGISTRATION_CONVERTED', 'PACKAGE_ALREADY_REPORTED', 'PACKAGE_NOT_REPORTED'];

function PackageContent({ orgSlug, seasonSlug, organization }: HajjPackagePageProps) {
  const copy = useHajjPackageCopy();
  const { load, reload, close, setView } = useHajjPackage(orgSlug, seasonSlug);
  // A link that stopped working or a registration that moved on in the meantime ends the form.
  const onRefused = (failure: PackageFailure) => {
    if (failure.status === 404) {
      close();
      return true;
    }
    const hasMovedOn = MOVED_ON.includes(failure.code);
    if (hasMovedOn) {
      void reload();
    }
    return hasMovedOn;
  };
  switch (load.kind) {
    case 'loading':
      return <p role="status">{copy('loading')}</p>;
    case 'invalid':
      return <InvalidLink organization={organization} />;
    case 'unreachable':
      return <Unreachable message={load.message} onRetry={() => void reload()} />;
    default:
      return load.view.state === 'converted' ? (
        <Converted view={load.view} />
      ) : (
        <PackageOpen
          view={load.view}
          orgSlug={orgSlug}
          token={load.token}
          onView={setView}
          onRefused={onRefused}
        />
      );
  }
}

/** Card #768: the customer's own page behind the link in the mail. */
export default function HajjPackagePage(props: HajjPackagePageProps) {
  useNoSessionRecording();
  return (
    <PackageInformalContext value={props.isInformal}>
      <Frame isDemoTravel={props.isDemoTravel}>
        <PackageContent {...props} />
      </Frame>
    </PackageInformalContext>
  );
}
