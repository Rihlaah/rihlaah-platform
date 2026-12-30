'use client';

import { useTranslations } from 'next-intl';

import HajjPotentialCommentList from './HajjPotentialCommentList';

import type { HajjPotentialComment } from '@/lib/services/hajj-potentials/potential-types';

/** Card #860: on a registration, the comments of the potential it came from; nothing without. */
export default function HajjPotentialCommentsBlock({
  comments = [],
}: {
  comments?: HajjPotentialComment[];
}) {
  const translate = useTranslations('hajj.dashboard.potentials.comments');
  if (!comments.length) {
    return null;
  }
  return (
    <section aria-labelledby="hajj-earlier-comments" className="rounded-lg bg-white p-6 shadow">
      <h2 id="hajj-earlier-comments" className="mb-2 text-xl font-semibold text-gray-900">
        {translate('earlier')}
      </h2>
      <HajjPotentialCommentList comments={comments} />
    </section>
  );
}
