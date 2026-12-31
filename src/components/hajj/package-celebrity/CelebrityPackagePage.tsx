'use client';

import { POSTHOG_BLOCK_CLASS } from '@/lib/observability/posthog/posthog-options';
import { CH_CONTAINER, CH_PAGE_PADDING } from '@/lib/utils/celebrity-package-styles';
import { useHajjPackage } from '@/hooks/useHajjPackage';
import { CelebrityPackageCopyContext, useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageRefusal } from '@/hooks/usePackageRefusal';

import CelebrityOpen from './CelebrityOpen';
import { CelebrityConverted, CelebrityInvalidLink, CelebrityUnreachable } from './CelebrityStatus';

import type { HajjPackagePageProps } from '../package/HajjPackagePage';

function Content({ orgSlug, seasonSlug, organization }: HajjPackagePageProps) {
  const copy = useHajjPackageCopy();
  const { load, reload, close, setView } = useHajjPackage(orgSlug, seasonSlug);
  const onRefused = usePackageRefusal({ close, reload });
  switch (load.kind) {
    case 'loading':
      return <p role="status">{copy('loading')}</p>;
    case 'invalid':
      return <CelebrityInvalidLink organization={organization} />;
    case 'unreachable':
      return <CelebrityUnreachable message={load.message} onRetry={() => void reload()} />;
    default:
      return load.view.state === 'converted' ? (
        <CelebrityConverted view={load.view} />
      ) : (
        <CelebrityOpen
          view={load.view}
          orgSlug={orgSlug}
          token={load.token}
          onView={setView}
          onRefused={onRefused}
        />
      );
  }
}

/** The customer's page with the design, order of fields and texts of celebrityhajj.nl. */
export default function CelebrityPackagePage(props: HajjPackagePageProps) {
  return (
    <CelebrityPackageCopyContext value>
      <main className={`${POSTHOG_BLOCK_CLASS} ${CH_CONTAINER} ${CH_PAGE_PADDING}`}>
        <Content {...props} />
      </main>
    </CelebrityPackageCopyContext>
  );
}
