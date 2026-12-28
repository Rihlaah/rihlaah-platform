import { useTranslations } from 'next-intl';

import { usePublicPagesState } from '@/hooks/queries/usePublicPagesState';

import type { HajjSeasonAddresses as Addresses } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #683: the slug (read-only, built by the database) and where the public page lives. Without
// an absolute address (local setups) only the path is shown.
// Card #756: an organization whose website runs on the site API has no Rihlaah page, so a notice
// takes the place of both addresses (the slug stays: the website asks for the season by it).

interface HajjSeasonAddressesProps {
  slug: string;
  addresses: Addresses;
}

function PublicAddresses({ addresses }: { addresses: Addresses }) {
  const translate = useTranslations('hajj.seasonForm.addresses');
  return (
    <>
      <div>
        <dt className="font-medium">{translate('rihlaah')}</dt>
        <dd className="font-mono break-all" dir="ltr">
          {addresses.rihlaahUrl ?? addresses.rihlaahPath}
        </dd>
      </div>
      {addresses.ownUrl && (
        <div>
          <dt className="font-medium">{translate('own')}</dt>
          <dd className="font-mono break-all" dir="ltr">
            {addresses.ownUrl}
          </dd>
        </div>
      )}
    </>
  );
}

export default function HajjSeasonAddresses({ slug, addresses }: HajjSeasonAddressesProps) {
  const translate = useTranslations('hajj.seasonForm.addresses');
  const publicPagesState = usePublicPagesState();
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-gray-900">{translate('title')}</h2>
      <dl className="mt-3 grid gap-2 text-sm text-gray-700">
        <div>
          <dt className="font-medium">{translate('slug')}</dt>
          <dd className="font-mono" dir="ltr">
            {slug}
          </dd>
        </div>
        {publicPagesState === 'on' && <PublicAddresses addresses={addresses} />}
      </dl>
      {publicPagesState === 'off' && (
        <p className="mt-3 text-sm text-gray-600">{translate('publicPagesOffNotice')}</p>
      )}
    </section>
  );
}
